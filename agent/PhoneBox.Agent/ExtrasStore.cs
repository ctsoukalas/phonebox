using System.Text.Json;
using System.Text.Json.Serialization;

namespace PhoneBox.Agent;

/// <summary>
/// The settings of this fork's widgets (Game performance and Twitch), kept in their own file next to config.json
/// (<c>extras.json</c>) rather than in <see cref="AgentConfig"/>. That keeps the fork's changes out of the shared config
/// code, and the Twitch tokens out of everything the settings page or the phone can read: only the endpoints in
/// <see cref="ExtraWidgets"/> touch this file, and they hand out a connection's state, never a token.
/// </summary>
public sealed class ExtrasSettings
{
    public PresentMonSettings PresentMon { get; set; } = new();
    public TwitchSettings Twitch { get; set; } = new();
}

/// <summary>The Game performance widget's PresentMon: off until switched on in Settings; an empty path looks in the usual places.</summary>
public sealed class PresentMonSettings
{
    [JsonConverter(typeof(OptInBoolJsonConverter))]
    public bool Enabled { get; set; }
    public string? Path { get; set; }
}

/// <summary>The Twitch connection: the user's own application's client id (a public client: no secret) and its tokens.</summary>
public sealed class TwitchSettings
{
    public string? ClientId { get; set; }
    public string? AccessToken { get; set; }
    public string? RefreshToken { get; set; }
    public string? UserId { get; set; }
    public string? Login { get; set; }
    public string? DisplayName { get; set; }
}

public sealed class ExtrasStore
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };
    private readonly string _path;
    private readonly Lock _gate = new();
    private ExtrasSettings? _cached;

    public ExtrasStore(string path) { _path = path; }

    /// <summary>A copy of the stored settings (defaults when the file is missing or unreadable).</summary>
    public ExtrasSettings Get()
    {
        lock (_gate) return Clone(_cached ??= Read());
    }

    /// <summary>Changes the settings and writes them at once (to a temporary file first, so a crash never leaves half a file).</summary>
    public void Update(Action<ExtrasSettings> change)
    {
        lock (_gate)
        {
            var next = Clone(_cached ??= Read());
            change(next);
            Directory.CreateDirectory(System.IO.Path.GetDirectoryName(_path)!);
            var temp = _path + ".tmp";
            File.WriteAllText(temp, JsonSerializer.Serialize(next, Json));
            File.Move(temp, _path, overwrite: true);
            _cached = next;
        }
    }

    private ExtrasSettings Read()
    {
        try { return JsonSerializer.Deserialize<ExtrasSettings>(File.ReadAllText(_path), Json) ?? new(); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException) { return new(); }
    }

    private static ExtrasSettings Clone(ExtrasSettings s) =>
        JsonSerializer.Deserialize<ExtrasSettings>(JsonSerializer.Serialize(s, Json), Json) ?? new();
}
