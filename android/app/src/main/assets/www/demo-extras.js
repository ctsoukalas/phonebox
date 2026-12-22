// This fork's part of the web demo (tools/pages/demo.js, which stays exactly as upstream has it, so upstream merges
// never conflict there): made-up answers in the agent's shapes for the fork's widgets. It does nothing outside the demo
// (no window.PhoneBoxDemo). It sits on top of demo.js's fetch: the panel imports it first from widgets/extras.js, the
// settings page loads it through fork-settings.js, both after demo.js has replaced fetch and before any API call.
//
// Sonar Mixer (SonarMixer): SteelSeries Sonar on the computer. Made-up mixer in Classic mode with Aux turned off in Sonar,
// so the widget's hiding shows; __demoSonar = 'stream' shows Streamer mode, 'offline' a Sonar that is not running. The
// demo treats the opt-in as on unless the settings turn it off. Added to /api/controls/state as `sonar`.
// Game performance shows a game at about 140 fps (__demoGamePerf = 'off', 'denied', 'nogame' shows those states);
// Display modes two displays, the second without HDR; Speed test runs for about six seconds; Twitch a connected account
// with three live channels. The settings cards' PresentMon switch and Twitch connection are kept in memory.
(() => {
  'use strict';
  if (!window.PhoneBoxDemo || window.__forkDemoExtras) return;
  window.__forkDemoExtras = true;
  const demoFetch = window.fetch;
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  const parse = (body) => { if (body == null || body === '') return null; try { return JSON.parse(body); } catch (_) { return String(body); } };
  const stored = () => { try { return JSON.parse(localStorage.getItem('pb-demo-config') || 'null'); } catch (_) { return null; } };
  // demo.js's config: kept in localStorage, made on its first API call (so ask for it once when it is not there yet)
  async function config() {
    let c = stored();
    if (!c) { await demoFetch('/api/config'); c = stored(); }
    return c || {};
  }
  // like demo.js's shownWidgets (AgentConfig.Widgets(enabledPagesOnly: true)): enabled pages, Smart Stack children included
  const shownWidgets = (c) => (c.pages || []).filter((p) => p.enabled !== false).flatMap((p) => p.widgets || [])
    .flatMap((w) => [w, ...(w.type === 'stack' ? (w.options?.widgets || []).filter((x) => x.enabled !== false) : [])]);

  // --- Sonar Mixer -----------------------------------------------------------------------------------------------------
  const sonarCh = (on = {}) => ['master', 'game', 'chat', 'media', 'aux', 'mic'].map((id, i) => ({ id, volume: [80, 100, 72, 30, 100, 65][i], muted: false, on: on[id] !== false }));
  const sonar = { mode: 'classic', channels: sonarCh({ aux: false }), streaming: sonarCh({ game: false, aux: false }), monitoring: sonarCh({ aux: false }), chatMix: 0 };
  const sonarShown = (c) => c.controls?.sonar !== false && shownWidgets(c).some((w) => w.type === 'sonar-mixer');
  const sonarControl = (c) => c.controls?.sonar !== false && shownWidgets(c).some((w) => w.type === 'sonar-mixer' && w.options?.control === true);
  const sonarState = (c) => {
    if (c.controls?.sonar === false) return { status: 'off', channels: [], streaming: [], monitoring: [] };
    if (!sonarShown(c)) return { status: 'idle', channels: [], streaming: [], monitoring: [] };
    if (window.__demoSonar === 'offline') return { status: 'offline', error: 'SteelSeries GG is not running', channels: [], streaming: [], monitoring: [] };
    const mode = window.__demoSonar === 'stream' ? 'stream' : sonar.mode;
    return { status: 'ok', error: null, mode, channels: mode === 'classic' ? sonar.channels : [], streaming: mode === 'stream' ? sonar.streaming : [],
      monitoring: mode === 'stream' ? sonar.monitoring : [], chatMix: sonar.chatMix, chatMixState: 'enabled' }; // ChatMix works in both modes (checked on Sonar)
  };
  // like SonarMixer.Route: "{mix}/{channel}" in the mode Sonar is in, volume 0-100, ChatMix -100-100
  function sonarCommand(c, q) {
    const op = q.get('op'), id = q.get('id'), value = q.has('value') ? Number(q.get('value')) : null;
    if (!sonarControl(c)) return { ok: false, error: "Allow changing Sonar from the phone in the Sonar Mixer widget's settings first" };
    const st = sonarState(c); if (st.status !== 'ok') return { ok: false, error: 'Sonar is offline' };
    if (op === 'chatmix') { if (st.chatMix == null || value == null || Math.abs(value) > 100) return { ok: false, error: 'This Sonar control is unavailable' }; sonar.chatMix = value; return { ok: true }; }
    const [mix, ch] = (id || '').split('/');
    const list = mix === 'classic' && st.mode === 'classic' ? sonar.channels : (mix === 'streaming' || mix === 'monitoring') && st.mode === 'stream' ? sonar[mix] : null;
    const row = list?.find((x) => x.id === ch); if (!row) return { ok: false, error: 'This Sonar control is unavailable' };
    if (op === 'volume' && value != null && value >= 0 && value <= 100) row.volume = value;
    else if (op === 'mute' && q.has('muted')) row.muted = q.get('muted') === 'true';
    else return { ok: false, error: 'This Sonar control is unavailable' };
    return { ok: true };
  }

  // --- ExtraWidgets.cs -------------------------------------------------------------------------------------------------
  const xd = {
    displays: [{ id: '\\\\.\\DISPLAY1', name: 'LG ULTRAGEAR', primary: true, hz: 144, rates: [60, 100, 120, 144], hdr: false },
      { id: '\\\\.\\DISPLAY2', name: 'DELL U2720Q', primary: false, hz: 60, rates: [30, 60], hdr: null }],
    nightLight: false,
    speed: { history: [
      { at: Date.now() - 86_400_000, downMbps: 482.3, upMbps: 41.9, pingMs: 11.2, jitterMs: 1.8 },
      { at: Date.now() - 3_600_000, downMbps: 511.7, upMbps: 43.4, pingMs: 9.8, jitterMs: 1.1 }], startedAt: 0 },
    presentMon: { enabled: true, path: '' },
    twitch: { clientId: 'abcdefghijklmnopqrstuvwxyz0123', connected: true, login: 'deskpanel', displayName: 'DeskPanel', pending: null },
  };
  const xWidgets = async (type, option) => shownWidgets(await config()).filter((w) => w.type === type && (!option || w.options?.[option] === true));
  async function extrasDemo(method, path, q, body) {
    if (path === '/api/gameperf') {
      const forced = window.__demoGamePerf;
      if (forced) return json({ status: forced, error: null, app: null, fps: null, low1: null, frameMs: null, history: [] });
      const t = Date.now() / 1000, fps = (s) => Math.round((141 + 9 * Math.sin(s / 7) + 4 * Math.sin(s * 1.3)) * 10) / 10;
      const now = fps(t);
      return json({ status: 'ok', error: null, app: 'Starfall', fps: now, low1: Math.round(now * 0.71 * 10) / 10, frameMs: Math.round(100000 / now) / 100,
        history: Array.from({ length: 60 }, (_, i) => fps(t - 59 + i)) });
    }
    if (path === '/api/display-modes') return json({ status: 'ok', displays: xd.displays, nightLight: xd.nightLight, control: (await xWidgets('display-modes', 'control')).length > 0 });
    if (path === '/api/display-modes/set' && method === 'POST') {
      if (!(await xWidgets('display-modes', 'control')).length) return json({ ok: false, error: "Allow changes from the phone in the Display modes widget's settings first" });
      const what = q.get('what'), value = Number(q.get('value')), d = xd.displays.find((x) => x.id === q.get('display'));
      if (what === 'nightlight' && (value === 0 || value === 1)) xd.nightLight = value === 1;
      else if (what === 'hdr' && d && d.hdr != null && (value === 0 || value === 1)) d.hdr = value === 1;
      else if (what === 'hz' && d && d.rates.includes(value)) d.hz = value;
      else return json({ ok: false, error: 'Unknown change' });
      return json({ ok: true });
    }
    if (path === '/api/speedtest' || path === '/api/speedtest/run') {
      const allowed = (await xWidgets('speedtest')).length > 0, sp = xd.speed;
      if (path.endsWith('/run') && method === 'POST') {
        if (!allowed) return json({ ok: false, error: 'Add a Speed test widget to an enabled page first' });
        if (!sp.startedAt) sp.startedAt = Date.now();
        return json({ ok: true });
      }
      let running = false, phase = null, progress = 0, liveMbps = null;
      if (sp.startedAt) {
        const e = (Date.now() - sp.startedAt) / 1000;
        if (e >= 6) { sp.history.push({ at: Date.now(), downMbps: 497.4, upMbps: 42.8, pingMs: 10.4, jitterMs: 1.4 }); sp.history = sp.history.slice(-30); sp.startedAt = 0; }
        else {
          running = true;
          [phase, progress] = e < 1 ? ['ping', e] : e < 3.5 ? ['down', (e - 1) / 2.5] : ['up', (e - 3.5) / 2.5];
          liveMbps = phase === 'down' ? 380 + 110 * progress : phase === 'up' ? 30 + 12 * progress : null;
        }
      }
      return json({ running, phase, progress, liveMbps, error: null, history: sp.history, allowed });
    }
    if (path === '/api/twitch') {
      const tw = xd.twitch, canOpen = (await xWidgets('twitch', 'open')).length > 0;
      if (!tw.connected) return json({ status: 'off', error: null, me: null, live: [], updated: null, canOpen });
      const ago = (m) => Date.now() - m * 60_000;
      return json({ status: 'ok', error: null, canOpen, updated: Date.now() - 20_000,
        me: { login: tw.login, name: tw.displayName, live: false, viewers: null, startedAt: null, title: null, game: null, followers: 1284 },
        live: [
          { login: 'pixelharbor', name: 'PixelHarbor', game: 'Factory Builder', title: 'Megabase day 41', viewers: 18450, startedAt: ago(214) },
          { login: 'quietspeedrun', name: 'QuietSpeedrun', game: 'Platformer Classics', title: 'Any% attempts', viewers: 2310, startedAt: ago(58) },
          { login: 'lofi_desk', name: 'lofi_desk', game: 'Music', title: 'beats to code to', viewers: 412, startedAt: ago(1290) }] });
    }
    if (path === '/api/twitch/open' && method === 'POST')
      return json((await xWidgets('twitch', 'open')).length ? { ok: true } : { ok: false, error: "Allow opening channels in the Twitch widget's settings first" });
    if (path === '/api/extras/presentmon') {
      if (method === 'POST') { const b = parse(body) || {}; xd.presentMon = { enabled: b.enabled === true, path: String(b.path || '').trim() }; }
      return json({ ok: true, enabled: xd.presentMon.enabled, path: xd.presentMon.path, found: 'C:\\Users\\you\\AppData\\Local\\PhoneBox\\tools\\PresentMon-2.3.0-x64.exe', windows: true });
    }
    const twStatus = () => json({ clientId: xd.twitch.clientId, connected: xd.twitch.connected, login: xd.twitch.connected ? xd.twitch.login : null,
      displayName: xd.twitch.connected ? xd.twitch.displayName : null, pending: xd.twitch.pending, error: null });
    if (path === '/api/twitch/status') return twStatus();
    if (path === '/api/twitch/client' && method === 'POST') {
      const id = String((parse(body) || {}).clientId || '').trim();
      if (id && !/^[a-z0-9]{1,64}$/.test(id)) return json({ error: 'A Twitch client ID has only lower-case letters and digits' }, 400);
      if (id !== xd.twitch.clientId) xd.twitch = { ...xd.twitch, clientId: id || null, connected: false, pending: null };
      return json({ ok: true });
    }
    if (path === '/api/twitch/connect' && method === 'POST') {
      if (!xd.twitch.clientId) return json({ error: "Save your Twitch application's client ID first" }, 400);
      xd.twitch.pending = { userCode: 'ABCD-EFGH', uri: 'https://www.twitch.tv/activate', expiresAt: Date.now() + 1_800_000 };
      setTimeout(() => { xd.twitch = { ...xd.twitch, connected: true, pending: null }; }, 4000); // the demo "enters" the code
      return twStatus();
    }
    if (path === '/api/twitch/disconnect' && method === 'POST') { xd.twitch = { ...xd.twitch, connected: false, pending: null }; return twStatus(); }
    // the Control Deck: Sonar's commands, and Sonar's state added to demo.js's
    if (path === '/api/controls/command/sonar' && method === 'POST') return json(sonarCommand(await config(), q));
    if (path === '/api/controls/state') {
      const r = await demoFetch(path);
      const state = await r.json();
      return json({ ...state, sonar: sonarState(await config()) }, r.status);
    }
    return null;
  }

  // the same test as demo.js's fetch: this origin's /api/ calls; everything else goes on to demo.js unchanged
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    const i = url.pathname.indexOf('/api/');
    if (url.origin === location.origin && i >= 0) {
      const answer = await extrasDemo((init.method || 'GET').toUpperCase(), url.pathname.slice(i), url.searchParams, init.body);
      if (answer) return answer;
    }
    return demoFetch(input, init);
  };
})();
