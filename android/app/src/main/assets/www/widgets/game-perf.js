// Game performance: the frame rate of the game in front, read by the agent from Intel's PresentMon (GamePerf.cs). Big
// FPS, the 1% low and the frame time, and a one-minute line. The agent runs PresentMon only while this widget asks (about
// once a second while its page is near) and the switch in desktop settings is on. Text goes through tp(); the
// translations live in extras-i18n.js.
import { api, h, icon, tp } from '../main.js';
import { W } from '../registry.js';
import { sparkLine } from './helpers.js';

const STATUS = {
  off: 'Turn on Game performance in desktop settings (Connections › Game performance)',
  unsupported: 'Game performance works on Windows only',
  missing: 'PresentMon was not found: set its path in desktop settings',
  denied: 'PresentMon needs administrator rights: run the PhoneBox agent as administrator, or add your user to the Performance Log Users group',
  idle: 'Starting PresentMon…',
  starting: 'Starting PresentMon…',
  nogame: 'No game is drawing frames',
  error: 'PresentMon stopped',
};

/** The colour band of a frame rate: smooth, playable or choppy. */
export function fpsBand(fps) { return fps >= 55 ? 'good' : fps >= 30 ? 'ok' : 'bad'; }

/** One decimal under 100 fps, whole numbers above. */
export function fmtFps(v) { return v == null ? '—' : v >= 100 ? String(Math.round(v)) : (Math.round(v * 10) / 10).toFixed(1); }

W['game-perf'] = {
  needs: ['tick'],
  create(box, { o }) {
    box.classList.add('xw', 'gperf');
    const app = h('span', 'xw-sub');
    const head = h('div', 'xw-head', icon('gamepad-2'), h('span', 'xw-title', o.title || tp('Game performance')), app);
    head.hidden = o.hideTitle === true;
    const fps = h('span', 'gperf-fps', '—');
    const main = h('div', 'gperf-main', fps, h('span', 'gperf-unit', tp('FPS')));
    const low = h('b', null, '—'), frame = h('b', null, '—');
    const facts = h('div', 'gperf-facts', h('span', null, tp('1% low'), ' ', low), h('span', null, tp('Frame time'), ' ', frame));
    const chart = h('canvas', 'gperf-chart');
    chart.hidden = o.chart === false;
    const status = h('div', 'xw-status');
    box.append(head, main, facts, chart, status);
    let alive = true, loading = false;

    const render = (s) => {
      const ok = s?.status === 'ok';
      box.classList.toggle('xw-off', !ok);
      main.hidden = facts.hidden = !ok;
      chart.hidden = !ok || o.chart === false;
      if (!ok) {
        app.textContent = '';
        const text = s ? tp(STATUS[s.status] || STATUS.error) : tp('Update the PhoneBox agent to use this widget');
        status.textContent = s?.status === 'error' && s.error ? text + ' · ' + s.error : text;
        return;
      }
      status.textContent = '';
      app.textContent = s.app || '';
      fps.textContent = fmtFps(s.fps);
      box.dataset.band = fpsBand(s.fps);
      low.textContent = fmtFps(s.low1);
      frame.textContent = s.frameMs == null ? '—' : s.frameMs.toFixed(1) + ' ' + tp('ms');
      if (!chart.hidden) sparkLine(chart, s.history, getComputedStyle(box).getPropertyValue('--band').trim() || '#1ed4a0');
    };

    return {
      async update() {
        if (loading || !alive) return;
        loading = true;
        try { const s = await api('/gameperf', 'GET', 4000); if (alive) render(s); }
        catch (e) { if (alive) render(e?.status === 404 ? null : { status: 'error', error: tp('The computer did not answer') }); }
        finally { loading = false; }
      },
      destroy() { alive = false; },
    };
  },
};
