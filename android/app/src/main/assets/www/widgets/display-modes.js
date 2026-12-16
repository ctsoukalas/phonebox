// Display modes: Night light, and each display's HDR switch and refresh rate, read and changed by the agent
// (DisplayModes.cs, Windows). Changes need the widget's "control" option, like the other widgets that change the
// computer; the agent refuses any refresh rate the display does not list itself. Translations: extras-i18n.js.
import { api, h, haptic, icon, toast, tp, tpv } from '../main.js';
import { W } from '../registry.js';
import { every } from './helpers.js';

async function send(what, values) {
  const q = new URLSearchParams({ what });
  for (const [k, v] of Object.entries(values)) if (v != null) q.set(k, String(v));
  const r = await api('/display-modes/set?' + q, 'POST', 8000);
  if (!r?.ok) throw new Error(r?.error || 'The computer did not answer');
}

const fail = (e) => toast(tp(e?.message || 'The computer did not answer'), 'err');

W['display-modes'] = {
  needs: ['tick'],
  create(box, { o }) {
    box.classList.add('xw', 'dmodes');
    const head = h('div', 'xw-head', icon('monitor'), h('span', 'xw-title', o.title || tp('Display modes')));
    head.hidden = o.hideTitle === true;
    const body = h('div', 'dmodes-body');
    const status = h('div', 'xw-status');
    box.append(head, body, status);
    let alive = true, busy = false, state = null;

    const act = async (what, values, button) => {
      if (busy) return;
      haptic(); busy = true; button.disabled = true; box.classList.add('dmodes-busy');
      try { await send(what, values); }
      catch (e) { fail(e); }
      finally { busy = false; button.disabled = false; box.classList.remove('dmodes-busy'); }
      await load(); // what the computer has now, also after a refusal
    };

    const toggle = (label, iconName, on, onClick, allowed) => {
      const b = h('button', 'dmodes-toggle' + (on ? ' on' : ''), icon(iconName), h('span', null, label), h('span', 'dmodes-state', tp(on ? 'On' : 'Off')));
      b.type = 'button'; b.disabled = !allowed; b.setAttribute('aria-pressed', String(on));
      b.onclick = () => onClick(b);
      return b;
    };

    const render = (s) => {
      state = s;
      if (!s || s.status !== 'ok') {
        box.classList.add('xw-off'); body.replaceChildren();
        status.textContent = !s ? tp('Update the PhoneBox agent to use this widget')
          : s.status === 'unsupported' ? tp('Display modes work on Windows only') : tp('The computer did not answer');
        return;
      }
      box.classList.remove('xw-off');
      const allowed = s.control === true;
      status.textContent = allowed ? '' : tp('Read only: allow changes in the widget settings');
      const rows = [];
      if (o.nightLight !== false && s.nightLight != null)
        rows.push(h('div', 'dmodes-row', toggle(tp('Night light'), s.nightLight ? 'moon' : 'sun', s.nightLight,
          (b) => act('nightlight', { value: s.nightLight ? 0 : 1 }, b), allowed)));
      for (const d of s.displays || []) {
        const name = h('div', 'dmodes-name', h('span', null, d.name), d.primary && (s.displays.length > 1) ? h('span', 'xw-sub', tp('Primary')) : null);
        const row = h('div', 'dmodes-display', name);
        if (o.hdr !== false && d.hdr != null)
          row.append(toggle(tp('HDR'), 'sun', d.hdr, (b) => act('hdr', { display: d.id, value: d.hdr ? 0 : 1 }, b), allowed));
        if (o.rates !== false && d.rates?.length > 1) {
          const chips = h('div', 'dmodes-rates');
          for (const hz of d.rates) {
            const c = h('button', 'chip-btn dmodes-rate' + (hz === d.hz ? ' on' : ''), tpv('{n} Hz', { n: hz }));
            c.type = 'button'; c.disabled = !allowed || hz === d.hz; c.setAttribute('aria-pressed', String(hz === d.hz));
            c.onclick = () => act('hz', { display: d.id, value: hz }, c);
            chips.append(c);
          }
          row.append(chips);
        } else if (d.hz) row.append(h('div', 'xw-sub', tpv('{n} Hz', { n: d.hz })));
        rows.push(row);
      }
      body.replaceChildren(...rows);
    };

    const load = async () => {
      try { const s = await api('/display-modes', 'GET', 6000); if (alive && !busy) render(s); return true; }
      catch (e) { if (alive && !busy) render(e?.status === 404 ? null : state?.status === 'ok' ? state : { status: 'error' }); return false; }
    };
    const poll = every(5000, load, 10_000);
    return { update: poll, destroy() { alive = false; } };
  },
};
