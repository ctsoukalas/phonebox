using System.Net;
using System.Text.Json;
using PhoneBox.Agent;
using Xunit;

/// <summary>SteelSeries Sonar against a fake GG and Sonar (answers captured from Sonar in GG on 2026-12-11), never the
/// real one: no test depends on Sonar being installed.</summary>
public sealed class SonarMixerTests : IDisposable
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "phonebox-sonar-" + Guid.NewGuid().ToString("N"));
    private readonly string _props;
    public SonarMixerTests()
    {
        Directory.CreateDirectory(_dir);
        _props = Path.Combine(_dir, "coreProps.json");
        File.WriteAllText(_props, """{"encryptedAddress":"127.0.0.1:57054","ggEncryptedAddress":"127.0.0.1:6327","address":"127.0.0.1:57044"}""");
    }
    public void Dispose() { try { Directory.Delete(_dir, true); } catch { } }

    private const string ClassicVolumes = """{"masters":{"stream":{},"classic":{"volume":1.0,"muted":false}},"devices":{"game":{"stream":{},"classic":{"volume":1.0,"muted":false}},"chatRender":{"stream":{},"classic":{"volume":1.0,"muted":false}},"chatCapture":{"stream":{},"classic":{"volume":1.0,"muted":true}},"media":{"stream":{},"classic":{"volume":0.29999998,"muted":false}},"aux":{"stream":{},"classic":{"volume":1.0,"muted":false}}}}""";
    private const string StreamerVolumes = """{"masters":{"stream":{"streaming":{"volume":0.5,"muted":false},"monitoring":{"volume":1.0,"muted":false}},"classic":{"volume":0.0,"muted":false}},"devices":{"game":{"stream":{"streaming":{"volume":1.0,"muted":false},"monitoring":{"volume":0.8,"muted":true}},"classic":{"volume":0.0,"muted":false}},"chatRender":{"stream":{"streaming":{"volume":1.0,"muted":false},"monitoring":{"volume":1.0,"muted":false}},"classic":{"volume":0.0,"muted":false}},"chatCapture":{"stream":{"streaming":{"volume":1.0,"muted":false},"monitoring":{"volume":1.0,"muted":false}},"classic":{"volume":0.0,"muted":false}},"media":{"stream":{"streaming":{"volume":1.0,"muted":false},"monitoring":{"volume":1.0,"muted":false}},"classic":{"volume":0.0,"muted":false}},"aux":{"stream":{"streaming":{"volume":1.0,"muted":false},"monitoring":{"volume":1.0,"muted":false}},"classic":{"volume":0.0,"muted":false}}}}""";
    private const string StreamRedirections = """[{"streamRedirectionId":"streaming","deviceId":"{a}","status":[{"role":"chatCapture","isEnabled":false},{"role":"chatRender","isEnabled":false},{"role":"game","isEnabled":false},{"role":"media","isEnabled":true},{"role":"aux","isEnabled":false}],"isRunning":true},{"streamRedirectionId":"monitoring","deviceId":"{b}","status":[{"role":"chatCapture","isEnabled":true},{"role":"chatRender","isEnabled":true},{"role":"game","isEnabled":true},{"role":"media","isEnabled":true},{"role":"aux","isEnabled":true}],"isRunning":false},{"streamRedirectionId":"mic","deviceId":"{c}","isRunning":true}]""";
    // the virtual devices Sonar lists in /audioDevices: one per added channel (Aux only after "Add aux channel")
    private static string Devices(bool aux = true) => "[" + string.Join(",", new[] { "game", "chatRender", "media", "chatCapture" }.Concat(aux ? ["aux"] : [])
        .Select(r => "{\"friendlyName\":\"SteelSeries Sonar - " + r + "\",\"role\":\"" + r + "\",\"dataFlow\":\"render\",\"state\":\"active\",\"isVad\":true}")
        .Append("{\"friendlyName\":\"Speakers\",\"role\":\"none\",\"dataFlow\":\"render\",\"state\":\"active\",\"isVad\":false}")) + "]";
    private static string SubApps(string address = "http://127.0.0.1:58699", bool ready = true, bool enabled = true) =>
        "{\"subApps\":{\"engine\":{\"name\":\"engine\",\"isEnabled\":true,\"isReady\":true,\"isRunning\":true},\"sonar\":{\"name\":\"sonar\",\"isEnabled\":" + (enabled ? "true" : "false") + ",\"isReady\":" + (ready ? "true" : "false") + ",\"isRunning\":true,\"metadata\":{\"encryptedWebServerAddress\":\"\",\"webServerAddress\":\"" + address + "\"}}}}";

    /// <summary>GG and Sonar: answers by "METHOD path" (path with the query); anything else is 404.</summary>
    private sealed class Fake : HttpMessageHandler
    {
        public readonly Dictionary<string, Func<HttpResponseMessage>> Routes = new();
        public readonly List<string> Calls = [];
        public void Json(string key, string body) => Routes[key] = () => new(HttpStatusCode.OK) { Content = new StringContent(body) };
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var key = request.Method.Method + " " + request.RequestUri!.GetLeftPart(UriPartial.Authority) + request.RequestUri.PathAndQuery;
            Calls.Add(key);
            return Task.FromResult(Routes.TryGetValue(key, out var answer) ? answer() : new HttpResponseMessage(HttpStatusCode.NotFound));
        }
    }

    private const string Gg = "https://127.0.0.1:6327", Sonar = "http://127.0.0.1:58699";
    private static Fake ClassicSonar(bool auxOn = true)
    {
        var f = new Fake();
        f.Json($"GET {Gg}/subApps", SubApps());
        f.Json($"GET {Sonar}/mode", "\"classic\"");
        f.Json($"GET {Sonar}/volumeSettings/classic", ClassicVolumes);
        f.Json($"GET {Sonar}/audioDevices", Devices(auxOn));
        f.Json($"GET {Sonar}/v1/chatMix", """{"balance":0.30000004,"state":"enabled","id":"00000000-0000-0000-0000-000000000000"}""");
        return f;
    }
    private SonarMixer Make(Fake fake) => new(new HttpClient(fake), _props);

    private static AgentConfig Config(bool sonar, string widgets, bool pageEnabled = true) => JsonSerializer.Deserialize<AgentConfig>(
        $$"""{"controls":{"sonar":{{(sonar ? "true" : "false")}}},"pages":[{"id":"p","enabled":{{(pageEnabled ? "true" : "false")}},"widgets":{{widgets}}}]}""",
        new JsonSerializerOptions { PropertyNameCaseInsensitive = true })!;
    private static readonly AgentConfig Shown = Config(true, """[{"type":"sonar-mixer","options":{"control":true}}]""");

    [Fact]
    public async Task FindsSonarThroughGgAndReadsTheClassicMixer()
    {
        var fake = ClassicSonar();
        using var sonar = Make(fake);
        Assert.True(await sonar.RefreshAsync(default));
        var s = sonar.State(Shown);
        Assert.Equal("ok", s.Status);
        Assert.Equal("classic", s.Mode);
        Assert.Equal(["master", "game", "chat", "media", "aux", "mic"], s.Channels.Select(c => c.Id));
        Assert.Equal(30, s.Channels.Single(c => c.Id == "media").Volume);
        Assert.True(s.Channels.Single(c => c.Id == "mic").Muted);
        Assert.All(s.Channels, c => Assert.True(c.On));
        Assert.Equal(30, s.ChatMix);
        Assert.Equal("enabled", s.ChatMixState);
        Assert.Empty(s.Streaming);
    }

    [Fact]
    public async Task AChannelTurnedOffInSonarIsMarkedOff()
    {
        using var sonar = Make(ClassicSonar(auxOn: false));
        await sonar.RefreshAsync(default);
        var channels = sonar.State(Shown).Channels;
        Assert.False(channels.Single(c => c.Id == "aux").On);
        Assert.True(channels.Single(c => c.Id == "master").On); // Master has no virtual device and is always on
        Assert.True(channels.Single(c => c.Id == "media").On);
    }

    [Fact]
    public async Task WithoutTheDeviceListEveryChannelShows()
    {
        var fake = ClassicSonar(auxOn: false);
        fake.Routes.Remove($"GET {Sonar}/audioDevices");
        using var sonar = Make(fake);
        Assert.True(await sonar.RefreshAsync(default));
        Assert.All(sonar.State(Shown).Channels, c => Assert.True(c.On));
    }

    [Fact]
    public async Task AChannelNotAddedIsOffInBothStreamerMixes()
    {
        var fake = ClassicSonar(auxOn: false);
        fake.Json($"GET {Sonar}/mode", "\"stream\"");
        fake.Json($"GET {Sonar}/volumeSettings/streamer", StreamerVolumes);
        fake.Json($"GET {Sonar}/streamRedirections", StreamRedirections);
        using var sonar = Make(fake);
        await sonar.RefreshAsync(default);
        Assert.False(sonar.State(Shown).Monitoring.Single(c => c.Id == "aux").On);
        Assert.False(sonar.State(Shown).Streaming.Single(c => c.Id == "aux").On);
        Assert.True(sonar.State(Shown).Monitoring.Single(c => c.Id == "game").On);
    }

    [Fact]
    public async Task ReadsBothMixesInStreamerMode()
    {
        var fake = ClassicSonar();
        fake.Json($"GET {Sonar}/mode", "\"stream\"");
        fake.Json($"GET {Sonar}/volumeSettings/streamer", StreamerVolumes);
        fake.Json($"GET {Sonar}/streamRedirections", StreamRedirections);
        using var sonar = Make(fake);
        await sonar.RefreshAsync(default);
        var s = sonar.State(Shown);
        Assert.Equal("stream", s.Mode);
        Assert.Empty(s.Channels);
        Assert.Equal(50, s.Streaming.Single(c => c.Id == "master").Volume);
        Assert.False(s.Streaming.Single(c => c.Id == "game").On);
        Assert.True(s.Streaming.Single(c => c.Id == "media").On);
        Assert.Equal(80, s.Monitoring.Single(c => c.Id == "game").Volume);
        Assert.True(s.Monitoring.Single(c => c.Id == "game").Muted);
        Assert.All(s.Monitoring, c => Assert.True(c.On));
    }

    [Fact]
    public async Task UsesTheOlderChatMixRouteWhenTheNewOneIsMissing()
    {
        var fake = ClassicSonar();
        fake.Routes.Remove($"GET {Sonar}/v1/chatMix");
        fake.Json($"GET {Sonar}/chatMix", """{"balance":-0.5,"state":"differentDeviceSelected"}""");
        using var sonar = Make(fake);
        await sonar.RefreshAsync(default);
        var s = sonar.State(Shown);
        Assert.Equal(-50, s.ChatMix);
        Assert.Equal("differentDeviceSelected", s.ChatMixState);
        Assert.Null(SonarMixer.Route(s, null, "chatmix", 10, null)); // not usable on another device
    }

    [Fact]
    public async Task WithoutChatMixTheFadersStillShow()
    {
        var fake = ClassicSonar();
        fake.Routes.Remove($"GET {Sonar}/v1/chatMix");
        using var sonar = Make(fake);
        Assert.True(await sonar.RefreshAsync(default));
        Assert.Null(sonar.State(Shown).ChatMix);
        Assert.Equal(6, sonar.State(Shown).Channels.Count);
    }

    [Fact]
    public async Task SaysWhyWhenGgIsNotInstalled()
    {
        File.Delete(_props);
        var fake = new Fake();
        using var sonar = Make(fake);
        Assert.False(await sonar.RefreshAsync(default));
        var s = sonar.State(Shown);
        Assert.Equal("offline", s.Status);
        Assert.Equal("SteelSeries GG is not installed", s.Error);
        Assert.Empty(fake.Calls);
    }

    [Theory]
    [InlineData(false, true, "Sonar is turned off in SteelSeries GG")]
    [InlineData(true, false, "Sonar is starting")]
    public async Task SaysWhyWhenSonarIsNotReady(bool enabled, bool ready, string error)
    {
        var fake = ClassicSonar();
        fake.Json($"GET {Gg}/subApps", SubApps(enabled: enabled, ready: ready));
        using var sonar = Make(fake);
        Assert.False(await sonar.RefreshAsync(default));
        Assert.Equal(error, sonar.State(Shown).Error);
        Assert.DoesNotContain(fake.Calls, c => c.Contains(Sonar));
    }

    [Fact]
    public async Task GgNotAnsweringIsOfflineNotACrash()
    {
        var fake = new Fake();
        fake.Routes[$"GET {Gg}/subApps"] = () => throw new HttpRequestException("refused");
        using var sonar = Make(fake);
        Assert.False(await sonar.RefreshAsync(default));
        Assert.Equal("SteelSeries GG is not running", sonar.State(Shown).Error);
    }

    [Theory]
    [InlineData("""{"ggEncryptedAddress":"10.0.0.5:6327"}""", null)]
    [InlineData("""{"ggEncryptedAddress":"evil.example:443"}""", null)]
    [InlineData(null, "http://192.168.1.20:58699")]
    [InlineData(null, "https://127.0.0.1:58699")]
    public async Task ContactsOnlyLoopbackAddresses(string? props, string? sonarAddress)
    {
        if (props is not null) File.WriteAllText(_props, props);
        var fake = ClassicSonar();
        if (sonarAddress is not null) fake.Json($"GET {Gg}/subApps", SubApps(sonarAddress));
        using var sonar = Make(fake);
        Assert.False(await sonar.RefreshAsync(default));
        Assert.All(fake.Calls, c => Assert.Contains("127.0.0.1", c));
        Assert.DoesNotContain(fake.Calls, c => c.Contains("/mode"));
    }

    [Fact]
    public async Task FindsSonarAgainAfterItMovesToAnotherPort()
    {
        var fake = ClassicSonar();
        using var sonar = Make(fake);
        Assert.True(await sonar.RefreshAsync(default));
        // Sonar restarted: the old port is gone and GG names a new one
        foreach (var key in fake.Routes.Keys.Where(k => k.Contains(Sonar)).ToList())
        {
            var answer = fake.Routes[key];
            fake.Routes[key.Replace("58699", "60001")] = answer;
            fake.Routes[key] = () => throw new HttpRequestException("refused");
        }
        fake.Json($"GET {Gg}/subApps", SubApps("http://127.0.0.1:60001"));
        Assert.True(await sonar.RefreshAsync(default));
        Assert.Equal("ok", sonar.State(Shown).Status);
        Assert.Contains(fake.Calls, c => c == "GET http://127.0.0.1:60001/mode");
    }

    [Fact]
    public async Task AChangeSonarTookShowsAtOnceWithoutReadingSonarAgain()
    {
        var fake = ClassicSonar();
        fake.Json($"PUT {Sonar}/volumeSettings/classic/aux/Volume/0.42", "{}");
        fake.Json($"PUT {Sonar}/volumeSettings/classic/game/Mute/true", "{}");
        fake.Json($"PUT {Sonar}/v1/chatMix?balance=-0.20", "{}");
        using var sonar = Make(fake);
        await sonar.RefreshAsync(default);
        var calls = fake.Calls.Count;
        Assert.True((await sonar.Act("classic/aux", "volume", 42, null, default)).Ok);
        Assert.True((await sonar.Act("classic/game", "mute", null, true, default)).Ok);
        Assert.True((await sonar.Act(null, "chatmix", -20, null, default)).Ok);
        Assert.Equal(calls + 3, fake.Calls.Count); // the three PUTs and nothing else: a dragged fader stays light
        var s = sonar.State(Shown);
        Assert.Equal(42, s.Channels.Single(c => c.Id == "aux").Volume);
        Assert.True(s.Channels.Single(c => c.Id == "game").Muted);
        Assert.Equal(-20, s.ChatMix);
    }

    [Fact]
    public async Task ARefusedChangeIsReportedAndSonarIsReadAgain()
    {
        var fake = ClassicSonar();
        using var sonar = Make(fake);
        await sonar.RefreshAsync(default);
        var reads = fake.Calls.Count(c => c.EndsWith("/mode"));
        var result = await sonar.Act("classic/aux", "volume", 42, null, default); // no PUT route: Sonar answers 404
        Assert.False(result.Ok);
        Assert.Equal("Sonar refused the change", result.Error);
        Assert.Equal(reads + 1, fake.Calls.Count(c => c.EndsWith("/mode"))); // read again: the mode may have changed
        Assert.Equal(100, sonar.State(Shown).Channels.Single(c => c.Id == "aux").Volume);
    }

    [Fact]
    public async Task NothingIsSentWhileSonarIsOffline()
    {
        File.Delete(_props);
        var fake = new Fake();
        using var sonar = Make(fake);
        await sonar.RefreshAsync(default);
        var result = await sonar.Act("classic/aux", "volume", 42, null, default);
        Assert.False(result.Ok);
        Assert.DoesNotContain(fake.Calls, c => c.StartsWith("PUT"));
    }

    private static SonarState State(string mode) => new("ok", null, mode,
        mode == "classic" ? SonarMixer.ChannelIds.Select(c => new SonarChannel(c, 50, false, true)).ToArray() : [],
        mode == "stream" ? SonarMixer.ChannelIds.Select(c => new SonarChannel(c, 50, false, true)).ToArray() : [],
        mode == "stream" ? SonarMixer.ChannelIds.Select(c => new SonarChannel(c, 50, false, true)).ToArray() : [],
        0, "enabled"); // Sonar offers ChatMix in both modes

    [Theory]
    // routes as Sonar has them: "Volume"/"Mute" in Classic, "volume"/"isMuted" in Streamer, Master capitalized
    [InlineData("classic", "classic/master", "volume", 100, null, "volumeSettings/classic/Master/Volume/1.00")]
    [InlineData("classic", "classic/chat", "volume", 5, null, "volumeSettings/classic/chatRender/Volume/0.05")]
    [InlineData("classic", "classic/mic", "mute", null, true, "volumeSettings/classic/chatCapture/Mute/true")]
    [InlineData("classic", "classic/game", "mute", 0, null, "volumeSettings/classic/game/Mute/false")]
    [InlineData("classic", null, "chatmix", -100, null, "v1/chatMix?balance=-1.00")]
    [InlineData("stream", "monitoring/game", "volume", 42, null, "volumeSettings/streamer/monitoring/game/volume/0.42")]
    [InlineData("stream", "streaming/master", "mute", null, true, "volumeSettings/streamer/streaming/Master/isMuted/true")]
    [InlineData("stream", null, "chatmix", 25, null, "v1/chatMix?balance=0.25")]
    // refused: a mix of the other mode, an unknown channel or op, values out of range
    [InlineData("stream", "classic/game", "volume", 42, null, null)]
    [InlineData("classic", "monitoring/game", "volume", 42, null, null)]
    [InlineData("classic", "classic/speakers", "volume", 42, null, null)]
    [InlineData("classic", "classic/game/../x", "volume", 42, null, null)]
    [InlineData("classic", "classic/game", "volume", 101, null, null)]
    [InlineData("classic", "classic/game", "volume", -1, null, null)]
    [InlineData("classic", "classic/game", "mute", 2, null, null)]
    [InlineData("classic", "classic/game", "solo", 1, null, null)]
    [InlineData("classic", null, "chatmix", 101, null, null)]
    public void BuildsOnlyTheRoutesSonarKnows(string mode, string? id, string op, int? value, bool? muted, string? route) =>
        Assert.Equal(route, SonarMixer.Route(State(mode), id, op, value, muted));

    [Fact]
    public void AnOffChannelCanStillBeChangedButAMissingOneCannot()
    {
        var s = State("classic") with { Channels = [new("master", 50, false, true), new("aux", 50, false, false)] };
        Assert.NotNull(SonarMixer.Route(s, "classic/aux", "volume", 10, null));
        Assert.Null(SonarMixer.Route(s, "classic/game", "volume", 10, null));
    }

    [Theory]
    [InlineData(true, """[{"type":"sonar-mixer","options":{"control":true}}]""", true, true, true)]
    [InlineData(true, """[{"type":"stack","options":{"widgets":[{"type":"sonar-mixer","options":{"control":true}}]}}]""", true, true, true)]
    [InlineData(true, """[{"type":"sonar-mixer"}]""", true, true, false)]          // control is off by default
    [InlineData(false, """[{"type":"sonar-mixer","options":{"control":true}}]""", true, false, false)] // opt-in off
    [InlineData(true, """[{"type":"sonar-mixer","options":{"control":true}}]""", false, false, false)] // disabled page
    [InlineData(true, """[{"type":"equalizer","options":{"control":true}}]""", true, false, false)]
    public void ReadsAndChangesSonarOnlyWithTheOptInAndTheWidget(bool optIn, string widgets, bool pageEnabled, bool shown, bool control)
    {
        var config = Config(optIn, widgets, pageEnabled);
        Assert.Equal(shown, SonarMixer.Shown(config));
        Assert.Equal(control, SonarMixer.ControlAllowed(config));
    }

    [Fact]
    public async Task ThePhoneSeesOffOrIdleWithoutTheOptInOrTheWidget()
    {
        using var sonar = Make(ClassicSonar());
        await sonar.RefreshAsync(default);
        Assert.Equal("off", sonar.State(Config(false, """[{"type":"sonar-mixer"}]""")).Status);
        Assert.Equal("idle", sonar.State(Config(true, "[]")).Status);
        Assert.Empty(sonar.State(Config(true, "[]")).Channels);
    }

    [Fact]
    public async Task ThePollerStopsQuietlyAndDoesNotReadSonarWhenNotWanted()
    {
        var fake = ClassicSonar();
        using var sonar = Make(fake);
        using var cts = new CancellationTokenSource(300);
        await sonar.RunAsync(() => false, cts.Token);
        Assert.Empty(fake.Calls);
    }
}
