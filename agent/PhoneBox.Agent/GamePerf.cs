using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Extensions.Hosting;

namespace PhoneBox.Agent;

/// <summary>
/// What the Game performance widget shows. <c>Status</c>: "off" (switched off in Settings), "unsupported" (not Windows),
/// "missing" (no PresentMon found), "denied" (PresentMon may not trace: the agent needs to run as administrator or the user
/// to be in the "Performance Log Users" group), "error" (PresentMon stopped; <c>Error</c> says why), "idle" (no widget
/// asked lately), "starting", "nogame" (nothing is drawing frames) or "ok". <c>Fps</c> is the average over the last second,
/// <c>Low1</c> the 1% low over the last ten seconds, <c>FrameMs</c> the average frame time, <c>History</c> one value a
/// second for the last minute.
/// </summary>
public sealed record GamePerfState(string Status, string? Error, string? App, double? Fps, double? Low1, double? FrameMs,
    IReadOnlyList<double> History)
{
    internal static GamePerfState Of(string status, string? error = null) => new(status, error, null, null, null, null, []);
}

/// <summary>One frame from a PresentMon CSV row: the process that drew it and the time since its previous frame.</summary>
internal readonly record struct PresentFrame(string App, int Pid, double Ms);

/// <summary>
/// The columns of PresentMon's CSV, found by name in its header line, so PresentMon 1.x, 2.x and its v1 metrics all read
/// the same: the process (Application, ProcessID) and the frame time (MsBetweenPresents, or FrameTime in newer builds).
/// </summary>
internal sealed class PresentMonCsv
{
    private readonly int _app, _pid, _ms, _count;
    private PresentMonCsv(int app, int pid, int ms, int count) { _app = app; _pid = pid; _ms = ms; _count = count; }

    /// <summary>The reader for a header line, or null when the line is not PresentMon's header.</summary>
    internal static PresentMonCsv? FromHeader(string line)
    {
        var cols = line.Split(',').Select(c => c.Trim()).ToArray();
        int Find(params string[] names)
        {
            foreach (var n in names)
            {
                var i = Array.FindIndex(cols, c => c.Equals(n, StringComparison.OrdinalIgnoreCase));
                if (i >= 0) return i;
            }
            return -1;
        }
        int app = Find("Application", "ProcessName"), pid = Find("ProcessID", "ProcessId"), ms = Find("MsBetweenPresents", "FrameTime", "MsBetweenAppStart");
        return app < 0 || pid < 0 || ms < 0 ? null : new(app, pid, ms, cols.Length);
    }

    /// <summary>One data row, or null for a row that is not a usable frame (a short row, NA, a frame time out of range).</summary>
    internal PresentFrame? Parse(string line)
    {
        var cols = line.Split(',');
        if (cols.Length < Math.Max(_app, Math.Max(_pid, _ms)) + 1) return null;
        if (!int.TryParse(cols[_pid].Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var pid)) return null;
        if (!double.TryParse(cols[_ms].Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var ms) || !double.IsFinite(ms) || ms is <= 0 or > 5000) return null;
        var app = cols[_app].Trim();
        return app.Length == 0 ? null : new(app, pid, ms);
    }
}

/// <summary>The frames of the last ten seconds, per process, and the figures the widget shows. Not thread-safe: the caller locks.</summary>
internal sealed class FrameStats
{
    internal const long WindowMs = 10_000, RecentMs = 1_000;
    private readonly Dictionary<int, (string App, Queue<(long At, double Ms)> Frames)> _byPid = [];

    internal void Add(PresentFrame f, long nowMs)
    {
        if (!_byPid.TryGetValue(f.Pid, out var entry)) _byPid[f.Pid] = entry = (f.App, new());
        entry.Frames.Enqueue((nowMs, f.Ms));
        if (entry.Frames.Count > 20_000) entry.Frames.Dequeue(); // a 1000 fps game for 10 s, then old frames go first
    }

    /// <summary>Drops what is older than the window, and processes with no frames left.</summary>
    internal void Trim(long nowMs)
    {
        foreach (var pid in _byPid.Keys.ToArray())
        {
            var q = _byPid[pid].Frames;
            while (q.Count > 0 && nowMs - q.Peek().At > WindowMs) q.Dequeue();
            if (q.Count == 0) _byPid.Remove(pid);
        }
    }

    /// <summary>
    /// The process to show: the one in front when it drew frames in the last two seconds, otherwise the one that drew the
    /// most of them (a game on another screen); null when nothing did.
    /// </summary>
    internal int? Pick(int? foreground, long nowMs)
    {
        int Recent(int pid) => _byPid[pid].Frames.Count(x => nowMs - x.At <= 2_000);
        if (foreground is { } fg && _byPid.ContainsKey(fg) && Recent(fg) > 0) return fg;
        var best = _byPid.Keys.Select(p => (Pid: p, N: Recent(p))).Where(x => x.N > 0).OrderByDescending(x => x.N).FirstOrDefault();
        return best.N > 0 ? best.Pid : null;
    }

    internal string? App(int pid) => _byPid.TryGetValue(pid, out var e) ? e.App : null;

    /// <summary>The average frame rate and frame time over the last second, and the 1% low over the window.</summary>
    internal (double Fps, double FrameMs, double Low1)? Figures(int pid, long nowMs)
    {
        if (!_byPid.TryGetValue(pid, out var e) || e.Frames.Count == 0) return null;
        var recent = e.Frames.Where(x => nowMs - x.At <= RecentMs).Select(x => x.Ms).ToArray();
        if (recent.Length == 0) return null;
        var frameMs = recent.Average();
        return (1000 / frameMs, frameMs, Low1(e.Frames.Select(x => x.Ms)));
    }

    /// <summary>The 1% low: the frame rate of the 99th percentile frame time (the slowest 1% of frames).</summary>
    internal static double Low1(IEnumerable<double> frameMs)
    {
        var sorted = frameMs.OrderBy(x => x).ToArray();
        if (sorted.Length == 0) return 0;
        var i = (int)Math.Floor(sorted.Length * 0.99);
        return 1000 / sorted[Math.Clamp(i, 0, sorted.Length - 1)];
    }
}

/// <summary>
/// The Game performance widget's reader: Intel's PresentMon (a free console program, see docs/EXTRA-WIDGETS.md) traces
/// every process that draws frames, and this class reads its CSV from standard output. PresentMon runs only while the
/// switch in Settings is on and a widget asked in the last 15 seconds, and is stopped (and tied to the agent's lifetime
/// with a job object) otherwise. The phone gets the drawing process's name and its frame figures, nothing else.
/// </summary>
public sealed class GamePerf(ExtrasStore extras, ILogger<GamePerf> log) : BackgroundService
{
    internal const string SessionName = "PhoneBoxGamePerf";
    private const long AskedWithinMs = 15_000;
    private static readonly string[] Ignored = ["dwm.exe", "PhoneBoxAgent.exe", "<error>", "<unknown>"];

    private readonly Lock _gate = new();
    private readonly FrameStats _stats = new();
    private readonly List<double> _history = [];
    private string? _historyApp;
    private long _askedAt = long.MinValue / 2;
    private volatile GamePerfState _state = GamePerfState.Of("idle");

    private static long Now => Environment.TickCount64;

    /// <summary>The state for the phone; a call counts as a widget asking, which keeps PresentMon running.</summary>
    public GamePerfState Read()
    {
        Interlocked.Exchange(ref _askedAt, Now);
        if (!OperatingSystem.IsWindows()) return GamePerfState.Of("unsupported");
        if (!extras.Get().PresentMon.Enabled) return GamePerfState.Of("off");
        return _state.Status == "idle" ? GamePerfState.Of("starting") : _state;
    }

    /// <summary>The PresentMon to run: the path set in Settings when it is a PresentMon executable, otherwise one on the PATH
    /// or in %LOCALAPPDATA%\PhoneBox\tools; null when there is none.</summary>
    public static string? Find(string? configured)
    {
        if (!string.IsNullOrWhiteSpace(configured)) return Usable(configured.Trim().Trim('"')) ? configured.Trim().Trim('"') : null;
        var dirs = (Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries)
            .Append(Path.Combine(AppPaths.LocalDir, "tools"));
        foreach (var dir in dirs)
        {
            try
            {
                if (!Directory.Exists(dir)) continue;
                var found = Directory.EnumerateFiles(dir, "PresentMon*.exe").Where(Usable).OrderByDescending(f => f, StringComparer.OrdinalIgnoreCase).FirstOrDefault();
                if (found is not null) return found;
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException) { }
        }
        return null;
    }

    /// <summary>Only an existing .exe whose name starts with "PresentMon" is ever started.</summary>
    internal static bool Usable(string path)
    {
        try
        {
            var name = Path.GetFileName(path);
            return Path.IsPathFullyQualified(path) && name.StartsWith("PresentMon", StringComparison.OrdinalIgnoreCase)
                && name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) && File.Exists(path);
        }
        catch (ArgumentException) { return false; }
    }

    /// <summary>The arguments: every process, CSV rows on standard output, our own named session (an old one is stopped first).</summary>
    internal static IEnumerable<string> Arguments() =>
        ["--output_stdout", "--no_track_display", "--stop_existing_session", "--session_name", SessionName, "--exclude", "dwm.exe"];

    /// <summary>A message PresentMon printed that means it may not trace.</summary>
    internal static bool IsDenied(string text) =>
        text.Contains("access denied", StringComparison.OrdinalIgnoreCase) || text.Contains("administrator", StringComparison.OrdinalIgnoreCase)
        || text.Contains("Performance Log Users", StringComparison.OrdinalIgnoreCase) || text.Contains("elevat", StringComparison.OrdinalIgnoreCase);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!OperatingSystem.IsWindows()) return;
        try
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                if (Wanted()) await RunPresentMon(stoppingToken);
                else _state = GamePerfState.Of("idle");
                await Task.Delay(1000, stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
    }

    private bool Wanted() => extras.Get().PresentMon.Enabled && Now - Interlocked.Read(ref _askedAt) <= AskedWithinMs;

    /// <summary>Runs PresentMon until no widget asks for a while, the switch goes off, or PresentMon stops; then waits before a retry.</summary>
    private async Task RunPresentMon(CancellationToken ct)
    {
        var exe = Find(extras.Get().PresentMon.Path);
        if (exe is null) { _state = GamePerfState.Of("missing"); await Task.Delay(4000, ct); return; }
        _state = GamePerfState.Of("starting");
        var psi = new ProcessStartInfo(exe) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
        foreach (var a in Arguments()) psi.ArgumentList.Add(a);
        Process? p;
        try { p = Process.Start(psi); }
        catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or InvalidOperationException)
        {
            _state = GamePerfState.Of(ex is System.ComponentModel.Win32Exception { NativeErrorCode: 740 } ? "denied" : "error", ex.Message);
            await Task.Delay(10_000, ct);
            return;
        }
        if (p is null) { _state = GamePerfState.Of("error", "PresentMon did not start"); return; }
#if WINDOWS
        JobObject.Track(p);
#endif
        lock (_gate) { _stats.Trim(long.MaxValue / 2); _history.Clear(); _historyApp = null; }
        var lastMessage = new StringBuilder();
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(ct);
        var stderr = Task.Run(async () =>
        {
            try { while (await p.StandardError.ReadLineAsync(stop.Token) is { } line) lock (lastMessage) { lastMessage.Clear().Append(line); } }
            catch (Exception ex) when (ex is OperationCanceledException or IOException or InvalidOperationException) { }
        }, CancellationToken.None);
        var stdout = Task.Run(() => ReadFrames(p, lastMessage, stop.Token), CancellationToken.None);
        try
        {
            while (!p.HasExited && Wanted())
            {
                Snapshot();
                await Task.WhenAny(stdout, Task.Delay(1000, ct));
            }
        }
        finally
        {
            stop.Cancel();
            try { if (!p.HasExited) p.Kill(entireProcessTree: true); } catch (Exception ex) when (ex is InvalidOperationException or System.ComponentModel.Win32Exception) { }
            await Task.WhenAll(stdout, stderr).WaitAsync(TimeSpan.FromSeconds(3), CancellationToken.None).ContinueWith(_ => { }, CancellationToken.None);
            p.Dispose();
            await StopSession(); // a killed PresentMon leaves its trace session behind
        }
        if (Wanted())
        {
            string message; lock (lastMessage) message = lastMessage.ToString().Trim();
            _state = GamePerfState.Of(IsDenied(message) ? "denied" : "error", message.Length > 0 ? message[..Math.Min(message.Length, 200)] : "PresentMon stopped");
            log.LogInformation("Game performance: PresentMon stopped ({Message})", message);
            await Task.Delay(10_000, ct); // not in a tight loop when PresentMon can't run
        }
    }

    /// <summary>Stops our named trace session with Windows' own logman; quietly, as it is usually gone already.</summary>
    private static async Task StopSession()
    {
        try
        {
            var psi = new ProcessStartInfo("logman.exe") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
            foreach (var a in new[] { "stop", SessionName, "-ets" }) psi.ArgumentList.Add(a);
            using var p = Process.Start(psi);
            if (p is null) return;
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            try { await p.WaitForExitAsync(timeout.Token); } catch (OperationCanceledException) { try { p.Kill(); } catch (InvalidOperationException) { } }
        }
        catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or InvalidOperationException) { }
    }

    private async Task ReadFrames(Process p, StringBuilder lastMessage, CancellationToken ct)
    {
        PresentMonCsv? csv = null;
        try
        {
            while (await p.StandardOutput.ReadLineAsync(ct) is { } line)
            {
                if (csv is null)
                {
                    csv = PresentMonCsv.FromHeader(line);
                    if (csv is null && line.Trim().Length > 0) lock (lastMessage) { lastMessage.Clear().Append(line); }
                    continue;
                }
                if (csv.Parse(line) is not { } frame || Ignored.Contains(frame.App, StringComparer.OrdinalIgnoreCase)) continue;
                lock (_gate) _stats.Add(frame, Now);
            }
        }
        catch (Exception ex) when (ex is OperationCanceledException or IOException or InvalidOperationException) { }
    }

    /// <summary>The figures of the process to show, once a second; the history starts again when another process is shown.</summary>
    private void Snapshot()
    {
        var now = Now;
        int? fg = ForegroundPid();
        lock (_gate)
        {
            _stats.Trim(now);
            if (_stats.Pick(fg, now) is not { } pid || _stats.App(pid) is not { } app || _stats.Figures(pid, now) is not { } f)
            {
                _state = GamePerfState.Of("nogame");
                return;
            }
            var name = app.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? app[..^4] : app;
            if (_historyApp != name) { _history.Clear(); _historyApp = name; }
            _history.Add(Math.Round(f.Fps, 1));
            if (_history.Count > 60) _history.RemoveAt(0);
            _state = new("ok", null, name, Math.Round(f.Fps, 1), Math.Round(f.Low1, 1), Math.Round(f.FrameMs, 2), [.. _history]);
        }
    }

    private static int? ForegroundPid()
    {
        if (!OperatingSystem.IsWindows()) return null;
        try
        {
            var h = GetForegroundWindow();
            return h != 0 && GetWindowThreadProcessId(h, out var pid) != 0 && pid != 0 ? (int)pid : null;
        }
        catch (Exception ex) when (ex is DllNotFoundException or EntryPointNotFoundException) { return null; }
    }

    [DllImport("user32.dll")] private static extern nint GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(nint hwnd, out uint pid);
}
