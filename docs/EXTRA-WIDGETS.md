# Game performance, Display modes, Speed test, Twitch, Habit tracker and Hydration reminder

[Back to PhoneBox](../README.md) · [User guide](GUIDE.md) · [Privacy](../PRIVACY.md)

Six widgets added in this fork. Add them in the layout editor like any other widget. Two of them need setting up first
in **Settings › Connections**.

| Widget | Category | Works on | Set up |
|---|---|---|---|
| Game performance | Computer | Windows | PresentMon, in **Settings › Connections › Game performance** |
| Display modes | Control Deck | Windows | Nothing. Tick **Allow changes from the phone** in the widget to change anything |
| Speed test | Computer | Windows, Linux, macOS | Nothing |
| Twitch | Web & data | Windows, Linux, macOS | A Twitch application, in **Settings › Connections › Twitch** |
| Habit tracker | Personal | The phone | Nothing |
| Hydration reminder | Personal | The phone | Nothing |

## Game performance

Shows the frame rate of the game in front: the average over the last second (large), the **1% low** (the frame rate of
the slowest 1% of frames over the last ten seconds), the average frame time, and a chart of the last minute. The number
is green from 55 fps, amber from 30 fps and red below that.

The agent reads the frames with Intel's [PresentMon](https://github.com/GameTechDev/PresentMon), a free console program
that traces every program drawing frames through DirectX or Vulkan. The widget shows the program in front of the screen.
When that one isn't drawing frames (a game on another monitor), it shows the busiest one instead. The Desktop Window Manager
is never shown.

### Set it up

1. Download the console version of PresentMon 2 (`PresentMon-2.x.x-x64.exe`) from its
   [releases](https://github.com/GameTechDev/PresentMon/releases).
2. Put it in `%LOCALAPPDATA%\PhoneBox\tools`, or in a folder on your `PATH`, or anywhere and enter its full path in
   **Settings › Connections › Game performance**. The card shows which file it found.
3. PresentMon needs permission to trace. Do one of these:
   - Add your user to the **Performance Log Users** group (`lusrmgr.msc`, or
     `net localgroup "Performance Log Users" %USERNAME% /add` from an administrator prompt), then sign out and in again.
   - Run the PhoneBox agent as administrator.
4. Turn on **Read game frame rates with PresentMon**.

PresentMon runs only while the switch is on and a Game performance widget asked in the last 15 seconds, so it stops
soon after you leave the widget's page. It runs in its own trace session (`PhoneBoxGamePerf`) and is closed with the agent.

| The widget says | What to do |
|---|---|
| Turn on Game performance in desktop settings | Step 4 |
| PresentMon was not found | Steps 1–2 |
| PresentMon needs administrator rights | Step 3 |
| No game is drawing frames | Start a game. A game that PresentMon can't trace (some OpenGL games) shows this too |

## Display modes

Switches **Night light**, each display's **HDR**, and its **refresh rate** among the rates Windows offers at the current
resolution. Displays that can't do HDR show no HDR switch. With several displays, each gets its own block.

Changes need **Allow changes from the phone** in the widget's settings, and only while that widget is on an enabled
page. The agent refuses any rate the display doesn't list itself. A refresh-rate change is saved like one made in
Windows Settings.

Windows keeps the Night light switch in an undocumented registry value. The agent changes it only when it reads exactly
the layout it knows (the one Windows 10 and 11 use today). Otherwise the widget hides the switch rather than guess.
On Windows 11 24H2 and later, HDR is switched with the newer HDR call, so Auto Color Management stays as it is.

## Speed test

Measures the computer's internet connection: **download** and **upload** in megabits per second, **ping** (the median
of ten requests) and **jitter** (how much they vary), against Cloudflare's speed test servers (`speed.cloudflare.com`).
Each direction runs four connections for eight seconds, and the first second is left out of the result.

A test runs when you tap **Run test**. If **Test automatically every N minutes** is set, it also runs while the widget
is on screen. Tests are at least a minute apart. The last 30 results are kept on the computer in `speedtest.json`, and
the chart shows their download speeds.

A test moves a few hundred megabytes on a fast line. Keep the automatic interval long, or at 0, on a metered connection.

## Twitch

Shows your own channel (**LIVE** with its viewers and uptime, or offline with its follower count) and the channels you
follow that are live now, most watched first, with their category and uptime. With **Open a channel on the computer when
tapped**, a tap opens the channel in the computer's browser.

### Set it up

1. Go to the [Twitch developer console](https://dev.twitch.tv/console/apps) and choose **Register Your Application**.
   - Name: anything, for example `PhoneBox`.
   - OAuth Redirect URL: `http://localhost` (it is not used, but Twitch asks for one).
   - Category: any.
   - Client Type: **Public**.
2. Copy the application's **Client ID** into **Settings › Connections › Twitch**, and choose **Save**.
3. Choose **Connect**. The card shows an address and a code. Open the address, sign in to Twitch, enter the code and
   allow access. The card then says **Connected as** your name.

PhoneBox asks for two permissions: reading the channels you follow (`user:read:follows`) and reading your follower count
(`moderator:read:followers`). The tokens are kept in `extras.json` next to the settings file and never reach the phone.
**Disconnect** removes them and revokes them at Twitch. Twitch is read at most once a minute, only while a widget asks.

## Habit tracker

One row per habit, one square per day (7, 14, 21 or 28 days, today on the right with an outline). Tap a square to tick
or untick that day. The flame shows the current streak: the days in a row up to today, or up to yesterday while today
is still open. The title line counts what is done today.

List the habits in the widget's settings, separated by commas (up to eight). The ticks are kept on the phone only, for
each widget on its own. They are not sent to the computer and not backed up with the settings.

## Hydration reminder

A glass that fills up towards your daily goal, buttons for your usual glass sizes, an undo button, the last 7 days as
bars (green where the goal was reached) and your streak once it reaches two days. Tap the glass to see the day's drinks
with their times: remove one with ×, or type any other amount.

Reminders go off between the times set in **Reminders from** and **Reminders until** (HH:MM, such as 09:00 and 21:00; an
end before the start runs past midnight), every N minutes (15 to 240), on the days ticked under **On these days**. A
reminder vibrates, can play a sound, lights the screen if Always-on display is showing, and asks **How much did you
drink?** over whatever page is showing. Tap a glass size to log it, **Snooze 10 min**, or **Skip**. An unanswered question
closes by itself after five minutes.

- **Wait the full interval after each drink** (on by default): the next reminder counts from your last drink or
  reminder, so drinking early pushes it back. Turned off, reminders fall on fixed times: the start time, then every
  interval after it.
- **Stop reminding once the goal is reached** (on by default): no more reminders that day.
- **Ask how much I drank after a reminder**: turned off, a reminder only vibrates or plays its sound.
- **Unit**: millilitres or fluid ounces. The goal and the glass sizes are in that unit. With ounces and the ml defaults
  still in place, it uses 68 fl oz and 8, 12, 16 and 20 fl oz.

Reminders need the PhoneBox app to be open on the phone, as for the Quick timer. They don't go off on the night screen,
and a reminder missed by more than half an hour (the app was closed) is dropped, not shown late. Everything is kept on
the phone, for each widget on its own. Nothing is sent to the computer.

This is separate from upstream's simpler **Water intake** widget (in Time), which stays as it was.

## Files

| File | What it holds |
|---|---|
| `extras.json` (next to `config.json`) | The PresentMon switch and path; the Twitch client ID and tokens |
| `speedtest.json` (next to `config.json`) | The last 30 speed test results |

## For developers

The agent side is wired in [ExtraWidgets.cs](../agent/PhoneBox.Agent/ExtraWidgets.cs). Each widget's code is in its
own file: `GamePerf.cs`, `DisplayModes.cs`, `SpeedTest.cs`, `TwitchMonitor.cs` and `ExtrasStore.cs`. The phone side
is in `widgets/extras.js` and the six modules it imports, with `extras.css`, `extras-i18n.js` (all 25 languages),
`hydration-i18n.js` (the Hydration reminder's text) and
`extras-settings.js` (the two settings cards). The upstream files changed are kept to a few lines, to make merges easy:

- `Program.cs` and `Lan.cs`: one line each.
- `main.js`: one import (`widgets/extras.js`, which imports the Sonar Mixer and the six widgets, the text files
  `sonar-i18n.js`, `extras-i18n.js` and `hydration-i18n.js`, and adds `sonar.css` and `extras.css`). The panel's
  `index.html` is left exactly as upstream has it: its script tags are where upstream works most.
- `settings.html`: one script tag, `fork-settings.js` after `icons.js`, which loads `demo-extras.js`, the text files
  and `extras-settings.js` in order. `extras-settings.js` also adds the Sonar option to Control Deck › Audio
  integration, so that line stays as upstream has it.
- `widgets.json`: six entries (seven with the Sonar Mixer), all right after the opening `[`, so no upstream line
  changes (upstream inserts its widgets in the middle; adding them at the end would mean editing upstream's last line).
- `tools/pages/demo.js`: untouched. The web demo's answers for the fork's widgets are in `www/demo-extras.js`, which
  wraps the demo's `fetch` (and adds `sonar` to `/api/controls/state`); `widgets/extras.js` imports it first and
  `fork-settings.js` loads it, and it does nothing outside the demo.
- `README.md`: the widget count, which is upstream's plus seven.

### Keeping upstream merges conflict-free

`scripts/update-phonebox.ps1` merges upstream every day. Git only conflicts when both sides change the same or
neighbouring lines, so:

- Never edit a line upstream owns when a new line or a new file will do. Long one-line lists are the worst
  (`WIDGET_ICONS` in `main.js`, `"controls"` in `config.default*.json`, the `finally` of `ControlDeck.ExecuteAsync`):
  add icons in `widgets/extras.js`, rely on a C# default instead of a key in the default configs, and put
  `ControlDeck` state in a partial file (`ControlDeck.Sonar.cs`) with a single hook line.
- The README count is the one shared line that has to change; the update script resolves its conflict by itself
  (counting `widgets.json` and `templates.json`). It also turns on git's rerere, so a conflict resolved by hand once
  is resolved the same way next time.
- Every other fork change to an upstream file only inserts lines. When upstream edits a line next to one of them,
  the update script runs `scripts/resolve-fork-insertions.py`: it takes upstream's version and puts the fork's lines
  back beside the neighbouring line upstream kept. It refuses a file where the fork changed an upstream line, so keep
  it that way: a changed upstream line (like the old `demo.js` and `settings.html` edits) means a conflict to fix by hand.

Tests: `ExtraWidgetsTests.cs`, `tools/ui-tests/extra-widgets.spec.js` and `tools/ui-tests/hydration.spec.js`.
