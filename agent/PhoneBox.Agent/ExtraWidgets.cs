namespace PhoneBox.Agent;

/// <summary>
/// The wiring of this fork's widgets (Game performance, Display modes, Speed test, Twitch; the Habit tracker lives on the
/// phone only), kept in one file so Program.cs and Lan.cs each need one line and upstream merges stay easy.
/// The phone may reach only the paths in <see cref="AllowedOverLan"/>; the Settings paths stay on the local port.
/// </summary>
internal static class ExtraWidgets
{
    /// <summary>The services; their files (extras.json, speedtest.json) go next to the settings file, also with --config.</summary>
    internal static void AddServices(IServiceCollection services, string configDir)
    {
        services.AddSingleton(_ => new ExtrasStore(Path.Combine(configDir, "extras.json")));
        services.AddSingleton<GamePerf>();
        services.AddHostedService(sp => sp.GetRequiredService<GamePerf>());
        services.AddSingleton<DisplayModes>();
        services.AddSingleton(sp => new SpeedTest(sp.GetRequiredService<ConfigStore>(), sp.GetRequiredService<ILogger<SpeedTest>>(), Path.Combine(configDir, "speedtest.json")));
        services.AddSingleton<TwitchMonitor>();
    }

    /// <summary>What the phone may use: the widgets' reads, and their actions (each checks its widget's own option).</summary>
    internal static bool AllowedOverLan(PathString path) =>
        path == "/api/gameperf"
        || path == "/api/display-modes" || path == "/api/display-modes/set"
        || path == "/api/speedtest" || path == "/api/speedtest/run"
        || path == "/api/twitch" || path == "/api/twitch/open";

    internal static void Map(WebApplication app)
    {
        // ---- Game performance: the drawing process's name and frame figures (a read keeps PresentMon running)
        app.MapGet("/api/gameperf", (GamePerf perf, HttpResponse res) => { res.Headers.CacheControl = "no-store"; return Results.Json(perf.Read()); });
        // Settings: the switch, the path, and which PresentMon would run (local port only)
        app.MapGet("/api/extras/presentmon", (ExtrasStore store) =>
        {
            var p = store.Get().PresentMon;
            return Results.Json(new { enabled = p.Enabled, path = p.Path ?? "", found = GamePerf.Find(p.Path), windows = OperatingSystem.IsWindows() });
        });
        app.MapPost("/api/extras/presentmon", (PresentMonBody body, ExtrasStore store) =>
        {
            var path = (body.Path ?? "").Trim().Trim('"');
            if (path.Length > 0 && !GamePerf.Usable(path)) return Results.BadRequest(new { error = "Choose PresentMon's .exe file (its name starts with PresentMon)" });
            store.Update(x => { x.PresentMon.Enabled = body.Enabled == true; x.PresentMon.Path = path.Length == 0 ? null : path; });
            return Results.Json(new { ok = true, found = GamePerf.Find(path.Length == 0 ? null : path) });
        });

        // ---- Display modes
        app.MapGet("/api/display-modes", (DisplayModes modes, HttpResponse res) => { res.Headers.CacheControl = "no-store"; return Results.Json(modes.State()); });
        app.MapPost("/api/display-modes/set", (string? what, string? display, int? value, DisplayModes modes) =>
            modes.Set(what, display, value) is { } error ? Results.Json(new { ok = false, error }) : Results.Json(new { ok = true }));

        // ---- Speed test
        app.MapGet("/api/speedtest", (SpeedTest test, HttpResponse res) => { res.Headers.CacheControl = "no-store"; return Results.Json(test.State()); });
        app.MapPost("/api/speedtest/run", (SpeedTest test) =>
            test.Start() is { } error ? Results.Json(new { ok = false, error }) : Results.Json(new { ok = true }));

        // ---- Twitch: the widget's read and opening a channel, then the Settings connection (local port only)
        app.MapGet("/api/twitch", async (TwitchMonitor twitch, HttpResponse res, CancellationToken ct) =>
        {
            res.Headers.CacheControl = "no-store";
            return Results.Json(await twitch.Snapshot(ct));
        });
        app.MapPost("/api/twitch/open", (string? login, TwitchMonitor twitch) =>
            twitch.Open(login) is { } error ? Results.Json(new { ok = false, error }) : Results.Json(new { ok = true }));
        app.MapGet("/api/twitch/status", (TwitchMonitor twitch) => Results.Json(twitch.Status()));
        app.MapPost("/api/twitch/client", (TwitchClientBody body, TwitchMonitor twitch) =>
            twitch.SetClient(body.ClientId) is { } error ? Results.BadRequest(new { error }) : Results.Json(new { ok = true }));
        app.MapPost("/api/twitch/connect", async (TwitchMonitor twitch, CancellationToken ct) =>
        {
            string? error;
            try { error = await twitch.Connect(ct); }
            catch (Exception ex) when (ex is HttpRequestException or System.Text.Json.JsonException or KeyNotFoundException or TaskCanceledException) { error = "Twitch could not be reached"; }
            return error is null ? Results.Json(twitch.Status()) : Results.BadRequest(new { error });
        });
        app.MapPost("/api/twitch/disconnect", async (TwitchMonitor twitch, CancellationToken ct) => { await twitch.Disconnect(ct); return Results.Json(twitch.Status()); });
    }
}

internal sealed record PresentMonBody(bool? Enabled, string? Path);
internal sealed record TwitchClientBody(string? ClientId);
