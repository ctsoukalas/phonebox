namespace PhoneBox.Agent;

// This fork's Sonar Mixer state, kept out of ControlDeck.cs so upstream merges do not touch it: ControlDeck.cs only
// has one-line hooks (State, the "sonar" command and the RunAsync loop in ExecuteAsync).
public sealed partial class ControlDeck
{
    // SteelSeries Sonar for the Sonar Mixer widget (SonarMixer.cs), read only while the opt-in and a widget are on
    private readonly SonarMixer _sonar = new();

    // Started at the top of ExecuteAsync with `await using`, so upstream's long finally line stays untouched: when
    // ExecuteAsync ends, this waits for the polling loop (it ends on the stopping token) and frees Sonar's client.
    private SonarRun StartSonar(CancellationToken stoppingToken) => new(_sonar, _sonar.RunAsync(() => SonarMixer.Shown(_config.Get()), stoppingToken));

    private sealed class SonarRun(SonarMixer sonar, Task loop) : IAsyncDisposable
    {
        public async ValueTask DisposeAsync() { try { await loop; } finally { sonar.Dispose(); } }
    }
}
