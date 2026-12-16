using System.Text.Json;
using Microsoft.AspNetCore.Http;
using PhoneBox.Agent;
using Xunit;

/// <summary>This fork's widgets: Game performance (PresentMon's CSV and the frame figures), Display modes (the Night light
/// value and refresh rates), Speed test (its figures), Twitch (Helix answers) and their wiring. No test runs PresentMon,
/// touches the registry or a display, or talks to Cloudflare or Twitch.</summary>
public sealed class ExtraWidgetsTests : IDisposable
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "phonebox-extras-" + Guid.NewGuid().ToString("N"));
    public ExtraWidgetsTests() => Directory.CreateDirectory(_dir);
    public void Dispose() { try { Directory.Delete(_dir, true); } catch { } }

    // ---------------------------------------------------------------- Game performance

    [Fact]
    public void PresentMonV1HeaderAndRowsRead()
    {
        var csv = PresentMonCsv.FromHeader("Application,ProcessID,SwapChainAddress,Runtime,SyncInterval,PresentFlags,Dropped,TimeInSeconds,msInPresentAPI,msBetweenPresents,AllowsTearing");
        Assert.NotNull(csv);
        var f = csv!.Parse("Game.exe,4242,0x0000021D,DXGI,0,0,0,1.25,0.10,6.944,1");
        Assert.Equal(new PresentFrame("Game.exe", 4242, 6.944), f);
    }

    [Fact]
    public void PresentMonV2FrameTimeColumnRead()
    {
        var csv = PresentMonCsv.FromHeader("Application,ProcessID,SwapChainAddress,PresentRuntime,CPUStartTime,FrameTime,CPUBusy");
        Assert.Equal(16.6, csv!.Parse("Other.exe,10,0x1,DXGI,100.0,16.6,2.0")!.Value.Ms);
    }

    [Theory]
    [InlineData("Game.exe,abc,0x0,DXGI,0,0,0,1,0,6.9,1")]   // no process id
    [InlineData("Game.exe,1,0x0,DXGI,0,0,0,1,0,NA,1")]      // no frame time
    [InlineData("Game.exe,1,0x0,DXGI,0,0,0,1,0,0,1")]       // zero
    [InlineData("Game.exe,1,0x0,DXGI,0,0,0,1,0,99999,1")]   // out of range
    [InlineData("Game.exe,1")]                              // short
    public void PresentMonUnusableRowsSkipped(string row)
    {
        var csv = PresentMonCsv.FromHeader("Application,ProcessID,SwapChainAddress,Runtime,SyncInterval,PresentFlags,Dropped,TimeInSeconds,msInPresentAPI,msBetweenPresents,AllowsTearing")!;
        Assert.Null(csv.Parse(row));
    }

    [Fact]
    public void NotAPresentMonHeader() => Assert.Null(PresentMonCsv.FromHeader("error: failed to start trace session: access denied."));

    [Fact]
    public void FiguresAverageTheLastSecondAndTakeThe1PercentLowOverTheWindow()
    {
        var s = new FrameStats();
        // 99 frames of 10 ms and one of 50 ms in the window, the last second all 10 ms
        for (var i = 0; i < 99; i++) s.Add(new("Game.exe", 7, 10), 5_000 + i * 10);
        s.Add(new("Game.exe", 7, 50), 3_000);
        var f = s.Figures(7, 5_990)!.Value;
        Assert.Equal(100, f.Fps, 3);
        Assert.Equal(10, f.FrameMs, 3);
        Assert.Equal(20, f.Low1, 3); // 1000 / 50
    }

    [Fact]
    public void Low1IsTheSlowestPercent()
    {
        var times = Enumerable.Repeat(5.0, 198).Concat([20.0, 25.0]);
        Assert.Equal(50, FrameStats.Low1(times), 3); // the 198th of 200 sorted is 20 ms → 50 fps
    }

    [Fact]
    public void PickPrefersTheForegroundProcessThenTheBusiest()
    {
        var s = new FrameStats();
        for (var i = 0; i < 50; i++) s.Add(new("Browser.exe", 1, 16), 9_000 + i * 10);
        for (var i = 0; i < 10; i++) s.Add(new("Game.exe", 2, 8), 9_500 + i * 10);
        Assert.Equal(2, s.Pick(foreground: 2, nowMs: 10_000));
        Assert.Equal(1, s.Pick(foreground: 99, nowMs: 10_000));
        Assert.Null(s.Pick(foreground: null, nowMs: 30_000));
        s.Trim(30_000);
        Assert.Null(s.App(1));
    }

    [Theory]
    [InlineData("error: failed to start trace session: access denied.", true)]
    [InlineData("PresentMon requires either administrative privileges or to be run by a user in the Performance Log Users user group.", true)]
    [InlineData("error: unrecognized argument", false)]
    public void DeniedMessagesRecognised(string text, bool denied) => Assert.Equal(denied, GamePerf.IsDenied(text));

    [Fact]
    public void OnlyAPresentMonExecutableIsUsable()
    {
        var pm = Path.Combine(_dir, "PresentMon-2.3.0-x64.exe");
        var other = Path.Combine(_dir, "calc.exe");
        File.WriteAllText(pm, ""); File.WriteAllText(other, "");
        Assert.True(GamePerf.Usable(pm));
        Assert.False(GamePerf.Usable(other));
        Assert.False(GamePerf.Usable(Path.Combine(_dir, "PresentMon-missing.exe")));
        Assert.False(GamePerf.Usable("PresentMon.exe")); // not a full path
        Assert.Equal(pm, GamePerf.Find(pm));
        Assert.Null(GamePerf.Find(other));
    }

    [Fact]
    public void PresentMonRunsInItsOwnSessionOnStandardOutput()
    {
        var args = GamePerf.Arguments().ToArray();
        Assert.Contains("--output_stdout", args);
        Assert.Equal(GamePerf.SessionName, args[Array.IndexOf(args, "--session_name") + 1]);
    }

    // ---------------------------------------------------------------- Display modes: Night light

    // From the sem-reg crate's tests: Night light off, last changed by its schedule
    private static readonly byte[] OffBySchedule = Convert.FromHexString("434201000a0201002a06ae81d2a9062a2b0e1043420100c614e6fd92d6a99181ed0100000000");

    [Fact]
    public void NightLightValueParses()
    {
        var p = NightLightBlob.Parse(OffBySchedule)!;
        Assert.False(p.Active);
        Assert.False(p.Manual);
        Assert.Equal(1697939630UL, p.EpochSecs); // 2023-10-22
    }

    [Fact]
    public void NightLightTurnsOnAndOffWithALaterStamp()
    {
        var now = DateTimeOffset.FromUnixTimeSeconds(1_800_000_000);
        var on = NightLightBlob.With(OffBySchedule, true, now)!;
        var p = NightLightBlob.Parse(on)!;
        Assert.True(p.Active);
        Assert.True(p.Manual);
        Assert.Equal(1_800_000_000UL, p.EpochSecs);
        Assert.Equal((ulong)now.ToFileTime(), p.FileTime);
        var off = NightLightBlob.With(on, false, now)!;
        Assert.False(NightLightBlob.IsOn(off));
        Assert.Equal(1_800_000_002UL, NightLightBlob.Parse(off)!.EpochSecs); // never the same stamp twice, or Windows reverts it
        Assert.Equal(on.Length - 2, off.Length);
    }

    [Fact]
    public void AStampInThePastStillMovesForward()
    {
        var on = NightLightBlob.With(OffBySchedule, true, DateTimeOffset.FromUnixTimeSeconds(1_000))!;
        Assert.Equal(1697939632UL, NightLightBlob.Parse(on)!.EpochSecs);
    }

    [Theory]
    [InlineData("")]
    [InlineData("434201000a0201002a06")]
    [InlineData("434201000a0201002a06ae81d2a9062a2b0e1143420100c614e6fd92d6a99181ed0100000000")] // wrong length
    [InlineData("434201000a0201002a06ae81d2a9062a2b0e1043420100c615e6fd92d6a99181ed0100000000")] // unknown field
    [InlineData("434201000a0201002a06ae81d2a9062a2b0e1043420100c614e6fd92d6a99181ed010000000000")] // trailing byte
    public void AnUnknownNightLightValueIsNeverRewritten(string hex)
    {
        var data = Convert.FromHexString(hex);
        Assert.Null(NightLightBlob.IsOn(data));
        Assert.Null(NightLightBlob.With(data, true, DateTimeOffset.UtcNow));
    }

    [Theory]
    [InlineData(0UL)]
    [InlineData(127UL)]
    [InlineData(128UL)]
    [InlineData(1698725038UL)]
    [InlineData(ulong.MaxValue)]
    public void VlqRoundTrips(ulong value)
    {
        var bytes = new List<byte>();
        NightLightBlob.WriteVlq(bytes, value);
        var i = 0;
        Assert.Equal(value, NightLightBlob.ReadVlq([.. bytes], ref i));
        Assert.Equal(bytes.Count, i);
    }

    [Fact]
    public void RefreshRatesAreTheCurrentSizesDistinctRates()
    {
        var modes = new[] { (2560, 1440, 32, 60), (2560, 1440, 32, 144), (2560, 1440, 32, 144), (2560, 1440, 32, 120), (1920, 1080, 32, 240), (2560, 1440, 16, 75), (2560, 1440, 32, 1) };
        Assert.Equal([60, 120, 144], DisplayModes.Rates(modes, (2560, 1440, 32)));
    }

    // ---------------------------------------------------------------- Speed test

    [Fact]
    public void LatencyIsTheMedianWithoutTheFirstConnection()
    {
        var (ping, jitter) = SpeedTest.Figures([120, 10, 14, 12]);
        Assert.Equal(12, ping);
        Assert.Equal(3, jitter); // |14-10| and |12-14|
    }

    [Fact]
    public void MegabitsPerSecond()
    {
        Assert.Equal(100, SpeedTest.Mbps(12_500_000, 1), 6);
        Assert.Equal(0, SpeedTest.Mbps(1000, 0));
    }

    // ---------------------------------------------------------------- Twitch

    [Fact]
    public void HelixStreamsParseMostWatchedFirst()
    {
        using var doc = JsonDocument.Parse("""
        {"data":[
          {"user_login":"small_streamer","user_name":"Small","game_name":"Chess","title":" Rapid ","viewer_count":12,"started_at":"2026-12-15T10:00:00Z"},
          {"user_login":"big","user_name":"Big","game_name":"","title":"Hello","viewer_count":9001,"started_at":"bad"},
          {"user_login":"../evil","user_name":"x","viewer_count":5}
        ],"pagination":{}}
        """);
        var list = TwitchMonitor.ParseStreams(doc.RootElement);
        Assert.Equal(["big", "small_streamer"], list.Select(x => x.Login));
        Assert.Null(list[0].Game);
        Assert.Null(list[0].StartedAt);
        Assert.Equal("Rapid", list[1].Title);
        Assert.Equal(DateTimeOffset.Parse("2026-12-15T10:00:00Z").ToUnixTimeMilliseconds(), list[1].StartedAt);
    }

    [Fact]
    public void TokenAnswers()
    {
        using var ok = JsonDocument.Parse("""{"access_token":"a","refresh_token":"r","expires_in":1,"scope":[],"token_type":"bearer"}""");
        Assert.Equal(("a", "r"), TwitchMonitor.Tokens(ok.RootElement));
        using var pending = JsonDocument.Parse("""{"status":400,"message":"authorization_pending"}""");
        Assert.Null(TwitchMonitor.Tokens(pending.RootElement));
    }

    [Theory]
    [InlineData("abcdefghijklmnopqrstuvwxyz0123", true)]
    [InlineData("ABC", false)]
    [InlineData("abc def", false)]
    public void ClientIds(string id, bool ok) => Assert.Equal(ok, TwitchMonitor.ClientIdPattern().IsMatch(id));

    // ---------------------------------------------------------------- wiring and the settings file

    [Theory]
    [InlineData("/api/gameperf", true)]
    [InlineData("/api/display-modes/set", true)]
    [InlineData("/api/speedtest/run", true)]
    [InlineData("/api/twitch", true)]
    [InlineData("/api/twitch/open", true)]
    [InlineData("/api/twitch/status", false)]
    [InlineData("/api/twitch/connect", false)]
    [InlineData("/api/twitch/client", false)]
    [InlineData("/api/extras/presentmon", false)]
    public void ThePhoneReachesTheWidgetsButNotTheirSettings(string path, bool allowed)
    {
        Assert.Equal(allowed, ExtraWidgets.AllowedOverLan(new PathString(path)));
        Assert.Equal(allowed, Lan.AllowedOverLan(new PathString(path)));
    }

    [Fact]
    public void ExtrasSettingsAreSavedAndReadBack()
    {
        var file = Path.Combine(_dir, "extras.json");
        var store = new ExtrasStore(file);
        Assert.False(store.Get().PresentMon.Enabled);
        store.Update(x => { x.PresentMon.Enabled = true; x.Twitch.ClientId = "abc"; });
        var again = new ExtrasStore(file).Get();
        Assert.True(again.PresentMon.Enabled);
        Assert.Equal("abc", again.Twitch.ClientId);
        // a copy: changing it does not change the store
        again.Twitch.ClientId = "zzz";
        Assert.Equal("abc", store.Get().Twitch.ClientId);
    }

    [Fact]
    public void AnUnreadableSettingsFileReadsAsDefaults()
    {
        var file = Path.Combine(_dir, "extras.json");
        File.WriteAllText(file, "{ not json");
        Assert.False(new ExtrasStore(file).Get().PresentMon.Enabled);
    }
}
