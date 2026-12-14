using System.Globalization;
using System.Net;
using System.Text.Json;

namespace PhoneBox.Agent;

/// <summary>One Sonar channel as the phone's Sonar Mixer widget shows it: volume in percent, and whether Sonar has the
/// channel turned on (Media and Aux can be off; an off channel is hidden on the phone).</summary>
public sealed record SonarChannel(string Id, int Volume, bool Muted, bool On);

/// <summary>What the phone's Sonar Mixer widget shows. <c>Status</c>: "off" (the opt-in in Settings is off), "idle"
/// (no Sonar Mixer widget on an enabled page, so Sonar is not read), "offline" (GG or Sonar is not running or not ready
/// yet; <c>Error</c> says which) or "ok". In Classic mode <c>Channels</c> holds the channels; in Streamer mode
/// <c>Streaming</c> and <c>Monitoring</c> hold the two mixes. <c>ChatMix</c> is the balance from -100 (game) to 100
/// (chat), null when Sonar does not offer it; <c>ChatMixState</c> is Sonar's own word for it ("enabled" when usable).</summary>
public sealed record SonarState(string Status, string? Error, string? Mode, IReadOnlyList<SonarChannel> Channels,
    IReadOnlyList<SonarChannel> Streaming, IReadOnlyList<SonarChannel> Monitoring, int? ChatMix, string? ChatMixState);

/// <summary>
/// SteelSeries Sonar (part of SteelSeries GG) through its local REST API, found the way the community libraries find it:
/// coreProps.json names the GG server (HTTPS, self-signed, on loopback), GG's <c>/subApps</c> names Sonar's own web
/// server (HTTP on loopback, a new port every time Sonar starts), and Sonar's routes read and set the mixer. Polled
/// every 1.5 s only while the opt-in is on and a Sonar Mixer widget is on an enabled page; when Sonar is not there it
/// says "offline" and looks again every 5 s. Only loopback addresses are ever contacted.
/// </summary>
public sealed class SonarMixer : IDisposable
{
    internal const int PollMs = 1500, OfflineMs = 5000;
    internal static readonly string DefaultCoreProps = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "SteelSeries", "SteelSeries Engine 3", "coreProps.json");

    /// <summary>The phone's channel ids, in the order Sonar shows them.</summary>
    internal static readonly string[] ChannelIds = ["master", "game", "chat", "media", "aux", "mic"];
    // Sonar names one channel three ways: in the volume JSON (and stream redirection status), in the volume routes, and
    // in the classic redirections ("chat"/"mic" there). Checked against Sonar in GG on 2026-12-11.
    private static string JsonKey(string id) => id switch { "master" => "masters", "chat" => "chatRender", "mic" => "chatCapture", _ => id };
    private static string RouteKey(string id) => id switch { "master" => "Master", "chat" => "chatRender", "mic" => "chatCapture", _ => id };

    private static readonly SonarState Off = new("off", null, null, [], [], [], null, null);
    private static readonly SonarState Idle = Off with { Status = "idle" };

    private readonly HttpClient _http;
    private readonly string _coreProps;
    private readonly SemaphoreSlim _gate = new(1, 1);
    private string? _base;                 // Sonar's web server, e.g. http://127.0.0.1:58699 (guarded by _gate)
    private string _chatMixPath = "v1/chatMix"; // older Sonar builds answer on "chatMix" instead
    private volatile SonarState _state = Idle;

    public SonarMixer() : this(new HttpClient(NewHandler()) { Timeout = TimeSpan.FromSeconds(3) }, DefaultCoreProps) { }
    internal SonarMixer(HttpClient http, string coreProps) { _http = http; _coreProps = coreProps; }

    /// <summary>The GG server presents a self-signed certificate; it is accepted only from a loopback address, which is
    /// the only place this client connects to.</summary>
    private static HttpClientHandler NewHandler() => new()
    {
        UseProxy = false,
        AllowAutoRedirect = false,
        ServerCertificateCustomValidationCallback = (request, _, _, errors) =>
            errors == System.Net.Security.SslPolicyErrors.None || (request.RequestUri is { } uri && IsLoopback(uri)),
    };

    /// <summary>Whether an enabled page holds a Sonar Mixer widget and the opt-in is on: only then is Sonar read.</summary>
    internal static bool Shown(AgentConfig config) =>
        config.Controls.Sonar && config.Widgets(enabledPagesOnly: true).Any(w => w.Type == "sonar-mixer");

    /// <summary>Whether the phone may change Sonar: the opt-in is on and an enabled page holds a Sonar Mixer widget with
    /// "Allow changing Sonar from the phone" ticked (off by default), so removing or hiding the widget takes it away.</summary>
    internal static bool ControlAllowed(AgentConfig config) =>
        config.Controls.Sonar && config.Widgets(enabledPagesOnly: true).Any(w => w.Type == "sonar-mixer" && w.Bool("control") == true);

    /// <summary>The state for the phone, read from the last poll (never waits for Sonar).</summary>
    public SonarState State(AgentConfig config) => !config.Controls.Sonar ? Off : !Shown(config) ? Idle : _state;

    /// <summary>Polls while <paramref name="wanted"/> says so, until cancelled. Never throws.</summary>
    public async Task RunAsync(Func<bool> wanted, CancellationToken ct)
    {
        try
        {
            while (!ct.IsCancellationRequested)
            {
                var delay = PollMs;
                bool want;
                try { want = wanted(); } catch { want = false; }
                if (want) { if (!await RefreshAsync(ct)) delay = OfflineMs; }
                else _state = Idle; // values shown later come from a new read, not from minutes ago
                await Task.Delay(delay, ct);
            }
        }
        catch (OperationCanceledException) { }
    }

    /// <summary>Reads Sonar once, finding it again when the address it had stopped answering. False when it is offline.</summary>
    internal async Task<bool> RefreshAsync(CancellationToken ct)
    {
        await _gate.WaitAsync(ct);
        try { return await RefreshLocked(ct); }
        finally { _gate.Release(); }
    }

    private async Task<bool> RefreshLocked(CancellationToken ct)
    {
        // a second try with a fresh address: Sonar moves to a new port whenever it restarts
        for (var attempt = 0; attempt < 2; attempt++)
        {
            if (_base is null)
            {
                var (found, error) = await DiscoverAsync(ct);
                if (found is null) { _state = Off with { Status = "offline", Error = error }; return false; }
                _base = found;
            }
            try { _state = await ReadAsync(_base, ct); return true; }
            catch (Exception ex) when (Failure(ex, ct)) { _base = null; }
        }
        _state = Off with { Status = "offline", Error = "Sonar is not answering" };
        return false;
    }

    private static bool Failure(Exception ex, CancellationToken ct) =>
        ex is HttpRequestException or JsonException or InvalidDataException or KeyNotFoundException or InvalidOperationException
        || (ex is OperationCanceledException && !ct.IsCancellationRequested);

    /// <summary>Sonar's web server from coreProps.json and GG's sub-app list, or null with the reason for the phone.</summary>
    internal async Task<(string? Base, string? Error)> DiscoverAsync(CancellationToken ct)
    {
        string? gg;
        try
        {
            if (!File.Exists(_coreProps)) return (null, "SteelSeries GG is not installed");
            using var props = JsonDocument.Parse(await File.ReadAllTextAsync(_coreProps, ct));
            gg = props.RootElement.TryGetProperty("ggEncryptedAddress", out var a) && a.ValueKind == JsonValueKind.String ? a.GetString() : null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException) { return (null, "SteelSeries GG is not running"); }
        if (gg is null || !Uri.TryCreate("https://" + gg, UriKind.Absolute, out var ggUri) || !IsLoopback(ggUri)) return (null, "SteelSeries GG is not running");
        try
        {
            using var doc = await GetJson(new Uri(ggUri, "/subApps"), ct);
            if (!doc.RootElement.TryGetProperty("subApps", out var apps) || !apps.TryGetProperty("sonar", out var sonar))
                return (null, "This SteelSeries GG has no Sonar");
            if (!Flag(sonar, "isEnabled")) return (null, "Sonar is turned off in SteelSeries GG");
            if (!Flag(sonar, "isRunning") || !Flag(sonar, "isReady")) return (null, "Sonar is starting");
            var address = sonar.TryGetProperty("metadata", out var meta) && meta.ValueKind == JsonValueKind.Object
                && meta.TryGetProperty("webServerAddress", out var w) && w.ValueKind == JsonValueKind.String ? w.GetString() : null;
            if (!Uri.TryCreate(address, UriKind.Absolute, out var sonarUri) || sonarUri.Scheme != Uri.UriSchemeHttp || !IsLoopback(sonarUri))
                return (null, "Sonar is starting");
            return (sonarUri.GetLeftPart(UriPartial.Authority), null);
        }
        catch (Exception ex) when (Failure(ex, ct)) { return (null, "SteelSeries GG is not running"); }
    }

    internal static bool IsLoopback(Uri uri) =>
        uri.IsLoopback && (uri.Host == "localhost" || (IPAddress.TryParse(uri.Host, out var ip) && IPAddress.IsLoopback(ip)));

    private static bool Flag(JsonElement e, string name) => e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.True;

    private async Task<SonarState> ReadAsync(string root, CancellationToken ct)
    {
        string mode;
        using (var m = await GetJson(new Uri(root + "/mode"), ct))
            mode = m.RootElement.ValueKind == JsonValueKind.String ? m.RootElement.GetString()! : throw new InvalidDataException("mode");
        if (mode is not ("classic" or "stream")) throw new InvalidDataException("mode " + mode);
        var (chatMix, chatState) = await ReadChatMix(root, ct);
        var added = await ReadChannelDevices(root, ct);
        if (mode == "classic")
        {
            using var volumes = await GetJson(new Uri(root + "/volumeSettings/classic"), ct);
            return new("ok", null, mode, ParseClassic(volumes.RootElement, added), [], [], chatMix, chatState);
        }
        using (var volumes = await GetJson(new Uri(root + "/volumeSettings/streamer"), ct))
        using (var routes = await GetJson(new Uri(root + "/streamRedirections"), ct))
            return new("ok", null, mode, [], ParseStreamer(volumes.RootElement, routes.RootElement, "streaming", added),
                ParseStreamer(volumes.RootElement, routes.RootElement, "monitoring", added), chatMix, chatState);
    }

    /// <summary>The channels Sonar has added, by their JSON key: Sonar makes one virtual audio device per channel, and a
    /// channel that is not added (Aux until "Add aux channel") has none. Null when Sonar does not say, so every channel shows.</summary>
    private async Task<IReadOnlySet<string>?> ReadChannelDevices(string root, CancellationToken ct)
    {
        try
        {
            using var doc = await GetJson(new Uri(root + "/audioDevices"), ct);
            return ParseChannelDevices(doc.RootElement);
        }
        catch (Exception ex) when (Failure(ex, ct)) { return null; }
    }

    internal static IReadOnlySet<string>? ParseChannelDevices(JsonElement devices)
    {
        if (devices.ValueKind != JsonValueKind.Array) return null;
        var roles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var d in devices.EnumerateArray())
            if (d.ValueKind == JsonValueKind.Object && Flag(d, "isVad") && d.TryGetProperty("role", out var r) && r.ValueKind == JsonValueKind.String
                && (!d.TryGetProperty("state", out var st) || st.ValueKind != JsonValueKind.String || st.GetString() == "active"))
                roles.Add(r.GetString()!);
        return roles.Count == 0 ? null : roles; // no virtual device at all: an older Sonar that does not list them
    }

    /// <summary>The ChatMix balance; a Sonar without it (or with it on another device) still shows its faders.</summary>
    private async Task<(int?, string?)> ReadChatMix(string root, CancellationToken ct)
    {
        foreach (var path in _chatMixPath == "v1/chatMix" ? new[] { "v1/chatMix", "chatMix" } : ["chatMix", "v1/chatMix"])
        {
            using var response = await _http.GetAsync(new Uri(root + "/" + path), ct);
            if (response.StatusCode == HttpStatusCode.NotFound) continue;
            if (!response.IsSuccessStatusCode) return (null, null);
            _chatMixPath = path;
            using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
            return ParseChatMix(doc.RootElement);
        }
        return (null, null);
    }

    internal static (int? Balance, string? State) ParseChatMix(JsonElement e)
    {
        if (e.ValueKind != JsonValueKind.Object) return (null, null);
        var state = e.TryGetProperty("state", out var s) && s.ValueKind == JsonValueKind.String ? s.GetString() : null;
        int? balance = e.TryGetProperty("balance", out var b) && b.ValueKind == JsonValueKind.Number && b.TryGetDouble(out var d) && double.IsFinite(d)
            ? (int)Math.Round(Math.Clamp(d, -1, 1) * 100) : null;
        return (balance, state);
    }

    // Master has no virtual device of its own and is always there
    private static bool Added(string channel, IReadOnlySet<string>? added) => channel == "master" || added is null || added.Contains(JsonKey(channel));

    /// <summary>Classic mode: <c>masters.classic</c> and <c>devices.{key}.classic</c>; a channel is on when Sonar has added
    /// it (see <see cref="ParseChannelDevices"/>).</summary>
    internal static IReadOnlyList<SonarChannel> ParseClassic(JsonElement volumes, IReadOnlySet<string>? added) =>
        [.. ChannelIds.Select(c => Level(c, Node(volumes, c, "classic"), Added(c, added))).OfType<SonarChannel>()];

    /// <summary>Streamer mode, one mix ("streaming" or "monitoring"): <c>…stream.{mix}</c>; a channel is on when the mix's
    /// stream redirection has it enabled.</summary>
    internal static IReadOnlyList<SonarChannel> ParseStreamer(JsonElement volumes, JsonElement redirections, string mix, IReadOnlySet<string>? added = null)
    {
        var enabled = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
        if (redirections.ValueKind == JsonValueKind.Array)
            foreach (var r in redirections.EnumerateArray())
                if (r.ValueKind == JsonValueKind.Object && r.TryGetProperty("streamRedirectionId", out var id) && id.GetString() == mix
                    && r.TryGetProperty("status", out var status) && status.ValueKind == JsonValueKind.Array)
                    foreach (var s in status.EnumerateArray())
                        if (s.ValueKind == JsonValueKind.Object && s.TryGetProperty("role", out var role) && role.ValueKind == JsonValueKind.String)
                            enabled[role.GetString()!] = Flag(s, "isEnabled");
        return [.. ChannelIds.Select(c => Level(c, Node(volumes, c, "stream", mix), Added(c, added) && (c == "master" || enabled.GetValueOrDefault(JsonKey(c), true))))
            .OfType<SonarChannel>()];
    }

    private static JsonElement? Node(JsonElement volumes, string channel, params string[] path)
    {
        if (volumes.ValueKind != JsonValueKind.Object) return null;
        JsonElement node;
        if (channel == "master") { if (!volumes.TryGetProperty("masters", out node)) return null; }
        else if (!volumes.TryGetProperty("devices", out var devices) || devices.ValueKind != JsonValueKind.Object || !devices.TryGetProperty(JsonKey(channel), out node)) return null;
        foreach (var p in path)
            if (node.ValueKind != JsonValueKind.Object || !node.TryGetProperty(p, out node)) return null;
        return node.ValueKind == JsonValueKind.Object ? node : null;
    }

    // a channel Sonar does not report is left out rather than shown at a made-up level
    private static SonarChannel? Level(string id, JsonElement? node, bool on)
    {
        if (node is not { } n || !n.TryGetProperty("volume", out var v) || v.ValueKind != JsonValueKind.Number || !v.TryGetDouble(out var d) || !double.IsFinite(d)) return null;
        return new(id, (int)Math.Round(Math.Clamp(d, 0, 1) * 100), Flag(n, "muted"), on);
    }

    /// <summary>
    /// A change from the phone. <paramref name="id"/> is "{mix}/{channel}" where mix is "classic", "streaming" or
    /// "monitoring" and must match the mode Sonar is in; op "volume" takes 0–100, op "mute" takes <paramref name="muted"/>
    /// (or a value of 0/1), op "chatmix" takes -100–100 and no id. The caller checks <see cref="ControlAllowed"/>.
    /// </summary>
    public async Task<DeckResult> Act(string? id, string? op, int? value, bool? muted, CancellationToken ct)
    {
        await _gate.WaitAsync(ct);
        try
        {
            if (_base is null || _state.Status != "ok") return new(false, "Sonar is offline");
            string? path = Route(_state, id, op, value, muted, _chatMixPath);
            if (path is null) return new(false, "This Sonar control is unavailable");
            bool ok;
            try
            {
                using var response = await _http.PutAsync(new Uri(_base + "/" + path), null, ct);
                ok = response.IsSuccessStatusCode;
            }
            catch (Exception ex) when (Failure(ex, ct)) { ok = false; }
            // A fader sends while it moves, so a change Sonar took is written into the state it was read into rather than
            // read again (five requests); the next poll reads Sonar itself. A refusal reads it now: the mode may have changed.
            if (ok) _state = Patch(_state, id, op, value, muted);
            else await RefreshLocked(ct);
            return ok ? new(true) : new(false, "Sonar refused the change");
        }
        finally { _gate.Release(); }
    }

    /// <summary>The Sonar route for a phone request against the state Sonar is in, or null when the request does not fit it.</summary>
    internal static string? Route(SonarState state, string? id, string? op, int? value, bool? muted, string chatMixPath = "v1/chatMix")
    {
        static string Number(double v) => v.ToString("0.00", CultureInfo.InvariantCulture);
        if (op == "chatmix")
            return value is >= -100 and <= 100 && state.ChatMix is not null && state.ChatMixState == "enabled"
                ? $"{chatMixPath}?balance={Number(value.Value / 100.0)}" : null;
        var parts = (id ?? "").Split('/');
        if (parts.Length != 2 || !ChannelIds.Contains(parts[1])) return null;
        var (mix, channel) = (parts[0], parts[1]);
        var list = mix switch { "classic" => state.Mode == "classic" ? state.Channels : null, "streaming" or "monitoring" => state.Mode == "stream" ? (mix == "streaming" ? state.Streaming : state.Monitoring) : null, _ => null };
        if (list is null || !list.Any(c => c.Id == channel)) return null;
        // the classic routes say "Volume"/"Mute", the streamer ones "volume"/"isMuted": that is how Sonar has them
        var prefix = mix == "classic" ? $"volumeSettings/classic/{RouteKey(channel)}" : $"volumeSettings/streamer/{mix}/{RouteKey(channel)}";
        switch (op)
        {
            case "volume" when value is >= 0 and <= 100:
                return $"{prefix}/{(mix == "classic" ? "Volume" : "volume")}/{Number(value.Value / 100.0)}";
            case "mute":
                var m = muted ?? (value is 0 or 1 ? value == 1 : null);
                return m is null ? null : $"{prefix}/{(mix == "classic" ? "Mute" : "isMuted")}/{(m.Value ? "true" : "false")}";
            default: return null;
        }
    }

    /// <summary>The state with one change the phone made (and Sonar took): see <see cref="Route"/> for the request.</summary>
    internal static SonarState Patch(SonarState state, string? id, string? op, int? value, bool? muted)
    {
        if (op == "chatmix") return value is { } b ? state with { ChatMix = b } : state;
        var parts = (id ?? "").Split('/');
        if (parts.Length != 2) return state;
        IReadOnlyList<SonarChannel> Change(IReadOnlyList<SonarChannel> list) => [.. list.Select(c => c.Id != parts[1] ? c
            : op == "volume" && value is { } v ? c with { Volume = v }
            : op == "mute" && (muted ?? (value is 0 or 1 ? value == 1 : null)) is { } m ? c with { Muted = m } : c)];
        return parts[0] switch
        {
            "classic" => state with { Channels = Change(state.Channels) },
            "streaming" => state with { Streaming = Change(state.Streaming) },
            "monitoring" => state with { Monitoring = Change(state.Monitoring) },
            _ => state,
        };
    }

    private async Task<JsonDocument> GetJson(Uri uri, CancellationToken ct)
    {
        using var response = await _http.GetAsync(uri, ct);
        response.EnsureSuccessStatusCode();
        return JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
    }

    public void Dispose() { _http.Dispose(); _gate.Dispose(); }
}
