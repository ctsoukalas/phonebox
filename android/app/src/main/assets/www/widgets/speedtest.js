// Speed test: download, upload, latency and jitter of the computer's internet connection, measured by the agent against
// Cloudflare's speed test service (SpeedTest.cs) when asked from here: the Run button, or every N minutes while the
// widget is on screen when its option says so. The results are kept on the computer. Translations: extras-i18n.js.
import { PREVIEW, ago, api, h, haptic, icon, toast, tp } from '../main.js';
import { W } from '../registry.js';
import { sparkLine } from './helpers.js';

const PHASES = { ping: 'Latency', down: 'Download', up: 'Upload' };

/** Megabits as shown: whole numbers from 100 up, one decimal below. */
export function fmtMbps(v) { return v == null ? '—' : v >= 100 ? String(Math.round(v)) : (Math.round(v * 10) / 10).toFixed(1); }

/** True when an automatic test is due: switched on, none running, and the last one older than the interval. */
export function autoDue(minutes, last, running, now = Date.now()) {
  return minutes > 0 && !running && (!last || now - last.at >= minutes * 60_000);
}

W.speedtest = {
  needs: ['tick'],
  create(box, { o }) {
    box.classList.add('xw', 'spd');
    const auto = Math.min(1440, Math.max(0, Number.parseInt(o.autoMinutes, 10) || 0));
    const when = h('span', 'xw-sub');
    const head = h('div', 'xw-head', icon('zap'), h('span', 'xw-title', o.title || tp('Speed test')), when);
    head.hidden = o.hideTitle === true;
    const figure = (label, iconName) => {
      const value = h('b', 'spd-value', '—');
      return { value, el: h('div', 'spd-figure', h('span', 'spd-label', icon(iconName), tp(label)), h('span', null, value, h('span', 'spd-unit', tp('Mbps')))) };
    };
    const down = figure('Download', 'chevron-down'), up = figure('Upload', 'arrow-up');
    const ping = h('b', null, '—'), jitter = h('b', null, '—');
    const small = h('div', 'spd-small', h('span', null, tp('Ping'), ' ', ping), h('span', null, tp('Jitter'), ' ', jitter));
    const bar = h('progress', 'spd-progress'); bar.max = 1; bar.value = 0;
    const live = h('div', 'spd-live');
    const run = h('button', 'chip-btn spd-run', icon('play'), h('span', null, tp('Run test')));
    run.type = 'button';
    const chart = h('canvas', 'spd-chart');
    const status = h('div', 'xw-status');
    box.append(head, h('div', 'spd-figures', down.el, up.el), small, chart, h('div', 'spd-foot', bar, live, run), status);
    let alive = true, loading = false, state = null, nextPoll = 0, starting = false, autoTried = 0;

    const start = async (byHand) => {
      if (starting || state?.running || PREVIEW) return;
      starting = true;
      if (byHand) haptic();
      try {
        const r = await api('/speedtest/run', 'POST', 8000);
        if (!r?.ok && byHand) toast(tp(r?.error || 'The computer did not answer'), 'err');
        nextPoll = 0;
      } catch (e) { if (byHand) toast(tp('The computer did not answer'), 'err'); }
      finally { starting = false; }
    };
    run.onclick = () => start(true);

    const render = (s) => {
      state = s;
      if (!s) { box.classList.add('xw-off'); status.textContent = tp('Update the PhoneBox agent to use this widget'); run.disabled = true; return; }
      box.classList.remove('xw-off');
      const last = s.history?.at(-1);
      down.value.textContent = fmtMbps(last?.downMbps);
      up.value.textContent = fmtMbps(last?.upMbps);
      ping.textContent = last ? Math.round(last.pingMs) + ' ' + tp('ms') : '—';
      jitter.textContent = last ? Math.round(last.jitterMs) + ' ' + tp('ms') : '—';
      when.textContent = last ? ago(last.at) : '';
      run.disabled = s.running || !s.allowed;
      bar.hidden = live.hidden = !s.running;
      run.hidden = s.running;
      if (s.running) {
        bar.value = s.progress || 0;
        live.textContent = tp(PHASES[s.phase] || 'Latency') + (s.liveMbps != null ? ' · ' + fmtMbps(s.liveMbps) + ' ' + tp('Mbps') : '');
      }
      status.textContent = s.error ? tp(s.error) : !last && !s.running ? tp('No test yet') : '';
      const points = (s.history || []).map((x) => x.downMbps);
      chart.hidden = o.chart === false || points.length < 2;
      if (!chart.hidden) sparkLine(chart, points, getComputedStyle(box).getPropertyValue('--accent').trim() || '#2ea8f0');
    };

    return {
      async update() {
        if (loading || !alive || Date.now() < nextPoll) return;
        loading = true;
        try {
          const s = await api('/speedtest', 'GET', 4000);
          if (!alive) return;
          render(s);
          nextPoll = Date.now() + (s.running ? 700 : 30_000);
          // one automatic try per interval, so a test that keeps failing does not run again on every poll
          if (s.allowed && autoDue(auto, s.history?.at(-1), s.running) && Date.now() - autoTried >= auto * 60_000) { autoTried = Date.now(); start(false); }
        } catch (e) { if (alive) { if (e?.status === 404) render(null); nextPoll = Date.now() + 30_000; } }
        finally { loading = false; }
      },
      destroy() { alive = false; },
    };
  },
};
