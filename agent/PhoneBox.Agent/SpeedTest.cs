using System.Diagnostics;
using System.Text.Json;

namespace PhoneBox.Agent;

/// <summary>One finished speed test: when, download and upload in megabits per second, latency and jitter in milliseconds.</summary>
public sealed record SpeedResult(long At, double DownMbps, double UpMbps, double PingMs, double JitterMs);

/// <summary>
/// What the Speed test widget shows: whether a test is running and in which phase ("ping", "down", "up"), its progress
/// (0–1), the live speed of the phase, the last error, and the results so far (newest last, at most <see cref="SpeedTest.Keep"/>).
/// </summary>
public sealed record SpeedTestState(bool Running, string? Phase, double Progress, double? LiveMbps, string? Error,
    IReadOnlyList<SpeedResult> History, bool Allowed);

/// <summary>
/// The Speed test widget: latency, download and upload measured against Cloudflare's speed test service
/// (speed.cloudflare.com, the server behind speed.cloudflare.com's own page). A test runs only when the phone asks for one
/// from a Speed test widget on an enabled page, never by itself, one at a time and at most once a minute. The results are
/// kept in speedtest.json next to the settings file. Nothing but the test traffic goes to Cloudflare.
/// </summary>
public sealed class SpeedTest(ConfigStore config, ILogger<SpeedTest> log, string file) : IDisposable
{
    internal const string WidgetType = "speedtest";
    internal const int Keep = 30;
    internal const long MinGapMs = 60_000;
    private const string Base = "https://speed.cloudflare.com/";
    private const int Streams = 4, PhaseSeconds = 8, PingCount = 10;
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly HttpClient _http = new(new SocketsHttpHandler { PooledConnectionLifetime = TimeSpan.FromMinutes(1) }) { Timeout = TimeSpan.FromSeconds(30) };
    private readonly string _file = file;
    private readonly Lock _gate = new();
    private List<SpeedResult>? _history;
    private bool _running;
    private string? _phase, _error;
    private double _progress;
    private double? _live;
    private long _startedAt = long.MinValue / 2;

    internal static bool Allowed(AgentConfig c) => c.Widgets(enabledPagesOnly: true).Any(w => w.Type == WidgetType);

    public SpeedTestState State()
    {
        lock (_gate) return new(_running, _phase, Math.Round(_progress, 2), _live is { } l ? Math.Round(l, 1) : null, _error, [.. History()], Allowed(config.Get()));
    }

    /// <summary>Starts a test in the background. Null when it started (or one is already running), else why not.</summary>
    public string? Start()
    {
        if (!Allowed(config.Get())) return "Add a Speed test widget to an enabled page first";
        lock (_gate)
        {
            if (_running) return null;
            if (Environment.TickCount64 - _startedAt < MinGapMs) return "Wait a minute between speed tests";
            _running = true; _startedAt = Environment.TickCount64; _error = null; _phase = "ping"; _progress = 0; _live = null;
        }
        _ = Task.Run(RunAsync);
        return null;
    }

    private async Task RunAsync()
    {
        try
        {
            var (ping, jitter) = await Latency();
            Phase("down");
            var down = await Transfer(upload: false);
            Phase("up");
            var up = await Transfer(upload: true);
            var result = new SpeedResult(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), Math.Round(down, 1), Math.Round(up, 1), Math.Round(ping, 1), Math.Round(jitter, 1));
            lock (_gate)
            {
                var h = History();
                h.Add(result);
                if (h.Count > Keep) h.RemoveRange(0, h.Count - Keep);
                Save(h);
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or IOException or InvalidOperationException)
        {
            log.LogInformation("Speed test failed: {Message}", ex.Message);
            lock (_gate) _error = "The speed test server could not be reached";
        }
        finally { lock (_gate) { _running = false; _phase = null; _progress = 0; _live = null; } }
    }

    private void Phase(string phase) { lock (_gate) { _phase = phase; _progress = 0; _live = null; } }

    /// <summary>The median time to first byte of empty downloads, and the jitter: the average change between consecutive ones.</summary>
    private async Task<(double Ping, double Jitter)> Latency()
    {
        var times = new List<double>();
        for (var i = 0; i < PingCount; i++)
        {
            var sw = Stopwatch.StartNew();
            using var r = await _http.GetAsync(Base + "__down?bytes=0", HttpCompletionOption.ResponseHeadersRead);
            r.EnsureSuccessStatusCode();
            times.Add(sw.Elapsed.TotalMilliseconds);
            lock (_gate) _progress = (i + 1) / (double)PingCount;
        }
        return Figures(times);
    }

    /// <summary>The median of the times, the first one left out (it pays for the connection), and the jitter.</summary>
    internal static (double Ping, double Jitter) Figures(IReadOnlyList<double> times)
    {
        var used = times.Count > 2 ? times.Skip(1).ToArray() : times.ToArray();
        if (used.Length == 0) return (0, 0);
        var sorted = used.Order().ToArray();
        var median = sorted.Length % 2 == 1 ? sorted[sorted.Length / 2] : (sorted[sorted.Length / 2 - 1] + sorted[sorted.Length / 2]) / 2;
        var jitter = used.Length < 2 ? 0 : used.Zip(used.Skip(1), (a, b) => Math.Abs(b - a)).Average();
        return (median, jitter);
    }

    /// <summary>Megabits per second from a byte count and the seconds it took.</summary>
    internal static double Mbps(long bytes, double seconds) => seconds <= 0 ? 0 : bytes * 8 / seconds / 1_000_000;

    /// <summary>Several streams at once for a fixed time; the speed counts the bytes moved after the first second (slow start).</summary>
    private async Task<double> Transfer(bool upload)
    {
        long total = 0, warm = 0;
        var sw = Stopwatch.StartNew();
        using var stop = new CancellationTokenSource(TimeSpan.FromSeconds(PhaseSeconds));
        var chunk = new byte[256 * 1024];
        Random.Shared.NextBytes(chunk);
        async Task Stream()
        {
            try
            {
                while (!stop.IsCancellationRequested)
                {
                    if (upload)
                    {
                        using var content = new CountingContent(chunk, 40, n => Interlocked.Add(ref total, n), stop.Token);
                        using var r = await _http.PostAsync(Base + "__up", content, stop.Token);
                    }
                    else
                    {
                        using var r = await _http.GetAsync(Base + "__down?bytes=25000000", HttpCompletionOption.ResponseHeadersRead, stop.Token);
                        r.EnsureSuccessStatusCode();
                        await using var body = await r.Content.ReadAsStreamAsync(stop.Token);
                        var buffer = new byte[64 * 1024];
                        int n;
                        while ((n = await body.ReadAsync(buffer, stop.Token)) > 0) Interlocked.Add(ref total, n);
                    }
                }
            }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { }
        }
        var streams = Enumerable.Range(0, Streams).Select(_ => Stream()).ToArray();
        var warmAt = 0.0;
        while (!streams.All(s => s.IsCompleted))
        {
            await Task.WhenAny(Task.WhenAll(streams), Task.Delay(250));
            var t = sw.Elapsed.TotalSeconds;
            var moved = Interlocked.Read(ref total);
            if (warmAt == 0 && t >= 1) { warmAt = t; warm = moved; }
            lock (_gate)
            {
                _progress = Math.Min(1, t / PhaseSeconds);
                if (warmAt > 0 && t > warmAt) _live = Mbps(moved - warm, t - warmAt);
            }
        }
        await Task.WhenAll(streams); // a stream that failed outright fails the test
        var seconds = sw.Elapsed.TotalSeconds;
        if (Interlocked.Read(ref total) == 0) throw new IOException("Nothing was transferred");
        return warmAt > 0 && seconds > warmAt ? Mbps(Interlocked.Read(ref total) - warm, seconds - warmAt) : Mbps(Interlocked.Read(ref total), seconds);
    }

    /// <summary>An upload body that repeats one chunk and counts the bytes as they leave.</summary>
    private sealed class CountingContent(byte[] chunk, int times, Action<int> sent, CancellationToken ct) : HttpContent
    {
        protected override async Task SerializeToStreamAsync(Stream stream, System.Net.TransportContext? context)
        {
            for (var i = 0; i < times && !ct.IsCancellationRequested; i++)
            {
                await stream.WriteAsync(chunk, ct);
                sent(chunk.Length);
            }
        }
        // no length: the body may end early when the phase's time is up
        protected override bool TryComputeLength(out long length) { length = 0; return false; }
    }

    private List<SpeedResult> History()
    {
        if (_history is not null) return _history;
        try { _history = JsonSerializer.Deserialize<List<SpeedResult>>(File.ReadAllText(_file), Json) ?? []; }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException) { _history = []; }
        return _history;
    }

    private void Save(List<SpeedResult> h)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_file)!);
            File.WriteAllText(_file + ".tmp", JsonSerializer.Serialize(h, Json));
            File.Move(_file + ".tmp", _file, overwrite: true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { log.LogWarning("Speed test: could not save the results: {Message}", ex.Message); }
    }

    public void Dispose() => _http.Dispose();
}
