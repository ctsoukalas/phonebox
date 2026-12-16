using System.Diagnostics;
using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace PhoneBox.Agent;

/// <summary>A live channel: its login (for the link), shown name, category, title, viewers and start (Unix ms).</summary>
public sealed record TwitchStream(string Login, string Name, string? Game, string? Title, int Viewers, long? StartedAt);

/// <summary>The connected account's own channel: whether it is live and with what, and its follower count.</summary>
public sealed record TwitchMe(string Login, string Name, bool Live, int? Viewers, long? StartedAt, string? Title, string? Game, int? Followers);

/// <summary>
/// What the Twitch widget shows. <c>Status</c>: "off" (not connected in Settings), "expired" (Twitch no longer accepts the
/// connection: connect again), "error" (Twitch could not be read; <c>Error</c> says why) or "ok".
/// </summary>
public sealed record TwitchState(string Status, string? Error, TwitchMe? Me, IReadOnlyList<TwitchStream> Live, long? Updated, bool CanOpen);

/// <summary>A sign-in waiting for the user: the code to type at the address, and when it expires (Unix ms).</summary>
public sealed record TwitchPending(string UserCode, string Uri, long ExpiresAt);

/// <summary>
/// The Twitch widget's reader. The user registers their own Twitch application (a public client, so there is no secret) and
/// connects it in Settings with Twitch's device sign-in: the agent shows a code, the user enters it on twitch.tv, and the
/// tokens are kept in extras.json on this computer. The phone gets channel names, titles, categories and viewer counts,
/// never a token. Twitch is read only when a widget asks, and at most once a minute.
/// </summary>
public sealed partial class TwitchMonitor(ExtrasStore extras, ConfigStore config, ILogger<TwitchMonitor> log) : IDisposable
{
    internal const string WidgetType = "twitch";
    internal const string Scopes = "user:read:follows moderator:read:followers";
    private const string Id = "https://id.twitch.tv/oauth2/", Helix = "https://api.twitch.tv/helix/";
    private const long FreshMs = 60_000;

    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(10) };
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly Lock _signIn = new();
    private TwitchState? _cached;
    private long _cachedAt = long.MinValue / 2;
    private TwitchPending? _pending;
    private string? _signInError;
    private CancellationTokenSource? _signInStop;

    [GeneratedRegex("^[A-Za-z0-9_]{1,25}$")] internal static partial Regex LoginPattern();
    [GeneratedRegex("^[a-z0-9]{1,64}$")] internal static partial Regex ClientIdPattern();

    internal static bool OpenAllowed(AgentConfig c) => c.Widgets(enabledPagesOnly: true).Any(w => w.Type == WidgetType && w.Bool("open") == true);

    // ---------------------------------------------------------------- the widget

    public async Task<TwitchState> Snapshot(CancellationToken ct)
    {
        var canOpen = OpenAllowed(config.Get());
        var s = extras.Get().Twitch;
        if (string.IsNullOrEmpty(s.AccessToken) || string.IsNullOrEmpty(s.ClientId) || string.IsNullOrEmpty(s.UserId))
            return new("off", null, null, [], null, canOpen);
        await _gate.WaitAsync(ct);
        try
        {
            if (_cached is { } c && Environment.TickCount64 - _cachedAt < FreshMs) return c with { CanOpen = canOpen };
            TwitchState state;
            try { state = await Read(ct); }
            catch (UnauthorizedAccessException) { state = new("expired", null, null, [], null, canOpen); }
            catch (Exception ex) when (ex is HttpRequestException or JsonException or KeyNotFoundException or InvalidOperationException
                                       || ex is TaskCanceledException && !ct.IsCancellationRequested)
            {
                log.LogInformation("Twitch: {Message}", ex.Message);
                state = new("error", "Twitch could not be reached", _cached?.Me, _cached?.Live ?? [], _cached?.Updated, canOpen);
            }
            _cached = state; _cachedAt = Environment.TickCount64;
            return state with { CanOpen = canOpen };
        }
        finally { _gate.Release(); }
    }

    private async Task<TwitchState> Read(CancellationToken ct)
    {
        var s = extras.Get().Twitch;
        var uid = Uri.EscapeDataString(s.UserId!);
        using var followed = await Helix_(Helix + "streams/followed?first=100&user_id=" + uid, ct);
        using var own = await Helix_(Helix + "streams?user_id=" + uid, ct);
        int? followers = null;
        try
        {
            using var f = await Helix_(Helix + "channels/followers?first=1&broadcaster_id=" + uid, ct);
            if (f.RootElement.TryGetProperty("total", out var t) && t.TryGetInt32(out var n)) followers = n;
        }
        // a connection without the followers permission (Twitch answers 401 for that too) still shows the rest
        catch (Exception ex) when (ex is HttpRequestException or UnauthorizedAccessException) { }
        var live = ParseStreams(followed.RootElement);
        var me = ParseStreams(own.RootElement).FirstOrDefault();
        var name = s.DisplayName ?? s.Login ?? "";
        return new("ok", null, new TwitchMe(s.Login ?? "", name, me is not null, me?.Viewers, me?.StartedAt, me?.Title, me?.Game, followers),
            live, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), false);
    }

    /// <summary>The streams in a Helix answer, the most watched first; rows without a valid login are left out.</summary>
    internal static IReadOnlyList<TwitchStream> ParseStreams(JsonElement root)
    {
        if (!root.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Array) return [];
        var list = new List<TwitchStream>();
        foreach (var e in data.EnumerateArray())
        {
            string? Str(string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
            var login = Str("user_login");
            if (login is null || !LoginPattern().IsMatch(login)) continue;
            long? started = DateTimeOffset.TryParse(Str("started_at"), System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.AssumeUniversal, out var d)
                ? d.ToUnixTimeMilliseconds() : null;
            var viewers = e.TryGetProperty("viewer_count", out var vc) && vc.TryGetInt32(out var n) ? n : 0;
            list.Add(new(login, Clip(Str("user_name"), 60) ?? login, Clip(Str("game_name"), 80), Clip(Str("title"), 140), viewers, started));
        }
        return [.. list.OrderByDescending(x => x.Viewers)];
    }

    private static string? Clip(string? s, int max) => string.IsNullOrWhiteSpace(s) ? null : s.Trim().Length <= max ? s.Trim() : s.Trim()[..max];

    /// <summary>A Helix GET with the stored token, refreshed once when Twitch says it expired. Throws UnauthorizedAccessException when it can't be.</summary>
    private async Task<JsonDocument> Helix_(string url, CancellationToken ct)
    {
        for (var attempt = 0; ; attempt++)
        {
            var s = extras.Get().Twitch;
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", s.AccessToken);
            req.Headers.Add("Client-Id", s.ClientId);
            using var r = await _http.SendAsync(req, ct);
            if (r.StatusCode == HttpStatusCode.Unauthorized)
            {
                if (attempt == 0 && await Refresh(ct)) continue;
                throw new UnauthorizedAccessException();
            }
            r.EnsureSuccessStatusCode();
            return JsonDocument.Parse(await r.Content.ReadAsStringAsync(ct));
        }
    }

    private async Task<bool> Refresh(CancellationToken ct)
    {
        var s = extras.Get().Twitch;
        if (string.IsNullOrEmpty(s.RefreshToken)) return false;
        using var r = await _http.PostAsync(Id + "token", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["client_id"] = s.ClientId!, ["grant_type"] = "refresh_token", ["refresh_token"] = s.RefreshToken,
        }), ct);
        if (!r.IsSuccessStatusCode) return false;
        using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync(ct));
        if (Tokens(doc.RootElement) is not { } t) return false;
        extras.Update(x => { x.Twitch.AccessToken = t.Access; x.Twitch.RefreshToken = t.Refresh ?? x.Twitch.RefreshToken; });
        return true;
    }

    internal static (string Access, string? Refresh)? Tokens(JsonElement e)
    {
        if (!e.TryGetProperty("access_token", out var a) || a.ValueKind != JsonValueKind.String || a.GetString() is not { Length: > 0 } access) return null;
        var refresh = e.TryGetProperty("refresh_token", out var rt) && rt.ValueKind == JsonValueKind.String ? rt.GetString() : null;
        return (access, refresh);
    }

    /// <summary>Opens a live channel (or the account's own) in the computer's browser; only one Twitch just listed, and only with the widget's option on.</summary>
    public string? Open(string? login)
    {
        if (!OpenAllowed(config.Get())) return "Allow opening channels in the Twitch widget's settings first";
        var known = _cached is { } c && (c.Live.Any(x => string.Equals(x.Login, login, StringComparison.OrdinalIgnoreCase))
            || string.Equals(c.Me?.Login, login, StringComparison.OrdinalIgnoreCase));
        if (login is null || !LoginPattern().IsMatch(login) || !known) return "Unknown channel";
        try { Process.Start(new ProcessStartInfo("https://www.twitch.tv/" + login.ToLowerInvariant()) { UseShellExecute = true })?.Dispose(); return null; }
        catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or InvalidOperationException) { return "The browser could not be opened"; }
    }

    // ---------------------------------------------------------------- Settings (local port only)

    public object Status()
    {
        var s = extras.Get().Twitch;
        lock (_signIn)
        {
            if (_pending is { } p && p.ExpiresAt < DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()) { _pending = null; _signInError = "expired"; }
            return new { clientId = s.ClientId, connected = !string.IsNullOrEmpty(s.AccessToken), login = s.Login, displayName = s.DisplayName, pending = _pending, error = _signInError };
        }
    }

    /// <summary>Saves the application's client id; a different one ends the connection made with the old one.</summary>
    public string? SetClient(string? clientId)
    {
        var id = (clientId ?? "").Trim();
        if (id.Length > 0 && !ClientIdPattern().IsMatch(id)) return "A Twitch client ID has only lower-case letters and digits";
        extras.Update(x =>
        {
            if (x.Twitch.ClientId == (id.Length == 0 ? null : id)) return;
            x.Twitch = new TwitchSettings { ClientId = id.Length == 0 ? null : id };
        });
        Forget();
        return null;
    }

    /// <summary>Starts the device sign-in: the code comes back at once, and the agent waits for the user in the background.</summary>
    public async Task<string?> Connect(CancellationToken ct)
    {
        var clientId = extras.Get().Twitch.ClientId;
        if (string.IsNullOrEmpty(clientId)) return "Save your Twitch application's client ID first";
        using var r = await _http.PostAsync(Id + "device", new FormUrlEncodedContent(new Dictionary<string, string> { ["client_id"] = clientId, ["scopes"] = Scopes }), ct);
        if (!r.IsSuccessStatusCode) return "Twitch refused the client ID: check that the application's client type is Public";
        using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync(ct));
        var e = doc.RootElement;
        var device = e.GetProperty("device_code").GetString()!;
        var interval = Math.Clamp(e.TryGetProperty("interval", out var iv) && iv.TryGetInt32(out var n) ? n : 5, 1, 30);
        var expires = Math.Clamp(e.TryGetProperty("expires_in", out var ex) && ex.TryGetInt32(out var m) ? m : 1800, 60, 3600);
        var pending = new TwitchPending(e.GetProperty("user_code").GetString()!, e.GetProperty("verification_uri").GetString()!,
            DateTimeOffset.UtcNow.AddSeconds(expires).ToUnixTimeMilliseconds());
        if (!pending.Uri.StartsWith("https://", StringComparison.Ordinal)) return "Twitch answered with an unexpected address";
        CancellationTokenSource stop;
        lock (_signIn)
        {
            _signInStop?.Cancel();
            _signInStop = stop = new CancellationTokenSource(TimeSpan.FromSeconds(expires));
            _pending = pending; _signInError = null;
        }
        _ = Task.Run(() => WaitForUser(clientId, device, interval, stop.Token));
        return null;
    }

    private async Task WaitForUser(string clientId, string device, int interval, CancellationToken ct)
    {
        try
        {
            while (!ct.IsCancellationRequested)
            {
                await Task.Delay(TimeSpan.FromSeconds(interval), ct);
                using var r = await _http.PostAsync(Id + "token", new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    ["client_id"] = clientId, ["scopes"] = Scopes, ["device_code"] = device,
                    ["grant_type"] = "urn:ietf:params:oauth:grant-type:device_code",
                }), ct);
                var text = await r.Content.ReadAsStringAsync(ct);
                if (!r.IsSuccessStatusCode)
                {
                    if (text.Contains("authorization_pending", StringComparison.Ordinal)) continue;
                    if (text.Contains("slow_down", StringComparison.Ordinal)) { interval += 5; continue; }
                    Finish(text.Contains("access_denied", StringComparison.Ordinal) ? "denied" : "expired");
                    return;
                }
                using var doc = JsonDocument.Parse(text);
                if (Tokens(doc.RootElement) is not { } t) { Finish("failed"); return; }
                var who = await WhoAmI(clientId, t.Access, ct);
                if (who is null) { Finish("failed"); return; }
                extras.Update(x =>
                {
                    x.Twitch.AccessToken = t.Access; x.Twitch.RefreshToken = t.Refresh;
                    x.Twitch.UserId = who.Value.Id; x.Twitch.Login = who.Value.Login; x.Twitch.DisplayName = who.Value.Name;
                });
                Forget();
                Finish(null);
                return;
            }
        }
        catch (OperationCanceledException) { Finish("expired"); }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or KeyNotFoundException or InvalidOperationException) { log.LogInformation("Twitch sign-in: {Message}", ex.Message); Finish("failed"); }
    }

    private void Finish(string? error) { lock (_signIn) { _pending = null; _signInError = error; } }

    private async Task<(string Id, string Login, string Name)?> WhoAmI(string clientId, string token, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, Helix + "users");
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        req.Headers.Add("Client-Id", clientId);
        using var r = await _http.SendAsync(req, ct);
        if (!r.IsSuccessStatusCode) return null;
        using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync(ct));
        if (!doc.RootElement.TryGetProperty("data", out var data) || data.GetArrayLength() == 0) return null;
        var u = data[0];
        var login = u.GetProperty("login").GetString() ?? "";
        if (!LoginPattern().IsMatch(login)) return null;
        return (u.GetProperty("id").GetString() ?? "", login, Clip(u.TryGetProperty("display_name", out var d) ? d.GetString() : null, 60) ?? login);
    }

    /// <summary>Ends the connection: the token is revoked at Twitch (when it answers) and removed here either way.</summary>
    public async Task Disconnect(CancellationToken ct)
    {
        var s = extras.Get().Twitch;
        lock (_signIn) { _signInStop?.Cancel(); _pending = null; _signInError = null; }
        if (!string.IsNullOrEmpty(s.AccessToken) && !string.IsNullOrEmpty(s.ClientId))
        {
            try
            {
                using var r = await _http.PostAsync(Id + "revoke", new FormUrlEncodedContent(new Dictionary<string, string> { ["client_id"] = s.ClientId, ["token"] = s.AccessToken }), ct);
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException) { }
        }
        extras.Update(x => x.Twitch = new TwitchSettings { ClientId = x.Twitch.ClientId });
        Forget();
    }

    private void Forget() { _cached = null; _cachedAt = long.MinValue / 2; }

    public void Dispose() { _http.Dispose(); _gate.Dispose(); _signInStop?.Dispose(); }
}
