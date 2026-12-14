// Sonar Mixer: SteelSeries Sonar's channels (volume + mute) and its ChatMix balance, read by the agent from Sonar's
// local API (SonarMixer.cs), drawn like Sonar's own mixer: a coloured header per channel, a fader, a mute button and
// ChatMix underneath. Faders send while they move (the newest position wins, one request at a time). The phone only
// sends a channel name and a number; changes need the widget's "control" option, like the other widgets that change
// the computer. Its text goes through tp() like every widget's; the translations live in sonar-i18n.js.
import { h, haptic, icon, t, toast, tp, tpv } from '../main.js';
import { W } from '../registry.js';
import { deckCommand, deckState } from './controls.js';

const CHANNELS = {
  master: { name: 'Master', icon: 'sliders-vertical', color: '#5b6cff' },
  game: { name: 'Game', icon: 'gamepad-2', color: '#1ed4a0' },
  chat: { name: 'Chat', icon: 'message-square', color: '#2ea8f0' },
  media: { name: 'Media', icon: 'tv', color: '#f0468c' },
  aux: { name: 'Aux', icon: 'plug', color: '#a77bff' },
  mic: { name: 'Mic', icon: 'mic', color: '#f5a20a' },
};
const STATUS = {
  off: 'Turn on SteelSeries Sonar in desktop settings (Control Deck › Optional audio integrations)',
  idle: 'Connecting to Sonar…',
};
const fail = e => toast(tp(e?.message || 'The computer did not answer'), 'err');

// A ping: a dot and two rings (drawn here, not SteelSeries' logo)
function sonarMark() {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'snr-mark');
  for (const [r, op] of [[2.4, 1], [6.5, 0.85], [10.5, 0.45]]) {
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', '12'); c.setAttribute('cy', '12'); c.setAttribute('r', String(r));
    if (r < 3) c.setAttribute('fill', 'currentColor');
    else { c.setAttribute('fill', 'none'); c.setAttribute('stroke', 'currentColor'); c.setAttribute('stroke-width', '2'); c.setAttribute('opacity', String(op)); }
    svg.append(c);
  }
  return svg;
}

// A fader that sends while it moves: the newest value goes out as soon as the one before it is answered, so a slow
// link never queues up stale positions. It follows the computer again a moment after the finger lets go.
function fader(label, send, { min = 0, max = 100, vertical = false } = {}) {
  const input = h('input', vertical ? 'snr-fader' : 'snr-range'); input.type = 'range'; input.min = min; input.max = max; input.step = 1;
  input.setAttribute('aria-label', label);
  let touching = false, holdUntil = 0, latest = null, sent = null, busy = false, failed = false;
  const fill = () => input.style.setProperty('--p', ((input.value - min) / (max - min) * 100) + '%');
  const pump = async () => {
    if (busy) return;
    busy = true;
    try {
      while (latest !== sent && !failed) {
        const value = latest; sent = value;
        try { await send(value); } catch (e) { failed = true; fail(e); }
        holdUntil = performance.now() + 900;
      }
    } finally { busy = false; }
  };
  let onMove = () => {};
  const move = () => { fill(); latest = +input.value; failed = false; onMove(); pump(); };
  input.addEventListener('pointerdown', () => { touching = true; });
  input.addEventListener('input', move);
  input.addEventListener('change', move);
  const release = () => { if (touching) { touching = false; holdUntil = performance.now() + 900; } };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) input.addEventListener(ev, release);
  return {
    input,
    onMove(fn) { onMove = fn; },
    // the computer's value, unless the fader is held, still sending, or was just let go (the state may predate it)
    set(value) { if (touching || busy || performance.now() < holdUntil || document.activeElement === input && latest !== null && latest !== value) return false; input.value = String(value); sent = latest = value; fill(); return true; },
  };
}

W['sonar-mixer'] = {
  needs: ['tick'],
  create(box, { o }) {
    box.classList.add('control-deck', 'sonar-mixer');
    const allowed = o.control === true;
    const mode = h('span', 'snr-mode');
    const head = h('div', 'snr-head', sonarMark(), h('span', 'snr-title', o.title || 'Sonar'), mode);
    head.hidden = o.hideTitle === true;
    const status = h('div', 'snr-status');
    const strips = h('div', 'snr-strips');
    const chat = h('div', 'snr-chatmix');
    box.append(head, status, strips, chat);
    const rows = new Map();
    let mixKey = '', alive = true, loading = false;

    const chatFader = fader('ChatMix', value => deckCommand('sonar', { op: 'chatmix', value }), { min: -100, max: 100 });
    const gameEnd = h('span', 'snr-chat-end'), chatEnd = h('span', 'snr-chat-end');
    gameEnd.style.color = CHANNELS.game.color; chatEnd.style.color = CHANNELS.chat.color;
    gameEnd.append(icon('gamepad-2')); chatEnd.append(icon('message-square'));
    chat.append(h('div', 'snr-chat-label', 'CHATMIX'), h('div', 'snr-chat-row', gameEnd, chatFader.input, chatEnd));

    const strip = id => {
      const ch = CHANNELS[id];
      const el = h('div', 'snr-strip'); el.style.setProperty('--c', ch.color);
      const top = h('div', 'snr-strip-head'); top.append(icon(ch.icon), h('span', 'snr-name', tp(ch.name)));
      const value = h('div', 'snr-value');
      const f = fader(tpv('{name} volume', { name: tp(ch.name) }), v => deckCommand('sonar', { op: 'volume', id: mixKey + '/' + id, value: v }), { vertical: true });
      f.onMove(() => { value.textContent = f.input.value + '%'; });
      const mute = h('button', 'snr-mute'); mute.type = 'button';
      let muted = false;
      mute.onclick = async () => {
        haptic(); mute.disabled = true;
        try { await deckCommand('sonar', { op: 'mute', id: mixKey + '/' + id, muted: !muted }); row.setMuted(!muted); }
        catch (e) { fail(e); }
        finally { mute.disabled = !allowed; }
      };
      el.append(top, value, h('div', 'snr-fader-well', f.input), mute);
      const row = {
        el, f, mute,
        setVolume(v) { if (f.set(v)) value.textContent = v + '%'; },
        setMuted(m) {
          muted = m; const action = m ? t('w.unmute') : t('w.mute');
          mute.replaceChildren(icon(m ? 'volume-x' : 'volume-2')); mute.title = action; mute.setAttribute('aria-label', action + ' ' + tp(ch.name));
          mute.setAttribute('aria-pressed', String(m)); el.classList.toggle('is-muted', m);
        },
      };
      return row;
    };

    const render = sonar => {
      if (!sonar) { status.textContent = tp('Update the PhoneBox agent to use the Sonar Mixer'); box.classList.add('snr-offline'); strips.replaceChildren(); rows.clear(); chat.hidden = true; return; }
      if (sonar.status !== 'ok') {
        status.textContent = sonar.status === 'offline' ? tp('Sonar offline') + (sonar.error ? ' · ' + tp(sonar.error) : '') : tp(STATUS[sonar.status] || 'Sonar offline');
        mode.textContent = '';
        box.classList.add('snr-offline'); strips.replaceChildren(); rows.clear(); chat.hidden = true; return;
      }
      box.classList.remove('snr-offline');
      status.textContent = allowed ? '' : tp('Read only: allow changes in the widget settings');
      // Streamer mode has two mixes; the widget shows the one picked in its options
      const mix = sonar.mode === 'stream' ? (o.mix === 'streaming' ? 'streaming' : 'monitoring') : 'classic';
      const list = (mix === 'classic' ? sonar.channels : mix === 'streaming' ? sonar.streaming : sonar.monitoring) || [];
      if (mix !== mixKey) { rows.clear(); mixKey = mix; }
      mode.textContent = mix === 'classic' ? tp('Classic') : tp('Streamer') + ' · ' + (mix === 'streaming' ? tp('Streaming') : tp('Monitoring'));
      const shown = list.filter(c => c.on !== false && CHANNELS[c.id]);
      const nodes = shown.map(c => {
        let row = rows.get(c.id);
        if (!row) { row = strip(c.id); rows.set(c.id, row); }
        row.setVolume(c.volume); row.f.input.disabled = !allowed; row.mute.disabled = !allowed; row.setMuted(!!c.muted);
        return row.el;
      });
      nodes.forEach((n, i) => { if (strips.children[i] !== n) strips.insertBefore(n, strips.children[i] || null); });
      [...strips.children].filter(n => !nodes.includes(n)).forEach(n => n.remove());
      for (const id of [...rows.keys()]) if (!shown.some(c => c.id === id)) rows.delete(id);
      strips.style.setProperty('--snr-n', String(Math.max(1, shown.length)));
      const chatUsable = sonar.chatMix != null && sonar.chatMixState === 'enabled';
      chat.hidden = o.chatMix === false || sonar.chatMix == null;
      chatFader.set(sonar.chatMix ?? 0); chatFader.input.disabled = !allowed || !chatUsable;
      chat.title = chatUsable ? '' : tp('ChatMix is unavailable in Sonar right now');
    };

    return {
      async update() {
        if (loading || !alive) return;
        loading = true;
        try { const data = await deckState(); if (alive) { render(data.sonar); box.classList.remove('deck-offline'); } }
        catch (_) { if (alive) { box.classList.add('deck-offline'); status.textContent = tp('Sonar offline'); } }
        finally { loading = false; }
      },
      destroy() { alive = false; },
    };
  },
};
