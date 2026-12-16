// Twitch: your own channel (live with its viewers, or offline with its followers) and the channels you follow that are
// live now, most watched first. The agent reads Twitch with the connection made in desktop settings (TwitchMonitor.cs),
// at most once a minute and only when asked; the phone never sees a token. With "open" on, a tap opens the channel in
// the computer's browser. Translations: extras-i18n.js.
import { LOCALE, api, h, haptic, icon, shortDur, toast, tp, tpv } from '../main.js';
import { W } from '../registry.js';
import { every } from './helpers.js';

const STATUS = {
  off: 'Connect Twitch in desktop settings (Connections › Twitch)',
  expired: 'Twitch sign-in expired: connect again in desktop settings',
  error: 'Twitch could not be reached',
};

/** Viewer counts as Twitch shows them: 950, 1.2K, 12K, 1.3M. */
export function fmtViewers(n) {
  if (n == null) return '—';
  const f = (v, d) => v.toLocaleString(LOCALE, { maximumFractionDigits: d });
  return n >= 1e6 ? f(n / 1e6, 1) + 'M' : n >= 1e4 ? f(Math.round(n / 1e3), 0) + 'K' : n >= 1e3 ? f(n / 1e3, 1) + 'K' : String(n);
}

W.twitch = {
  needs: ['tick'],
  create(box, { o }) {
    box.classList.add('xw', 'tw');
    const limit = Math.min(20, Math.max(1, Number.parseInt(o.limit, 10) || 8));
    const head = h('div', 'xw-head', icon('radio-tower'), h('span', 'xw-title', o.title || 'Twitch'));
    head.hidden = o.hideTitle === true;
    const me = h('div', 'tw-me');
    const list = h('div', 'tw-list');
    const status = h('div', 'xw-status');
    box.append(head, me, list, status);
    let alive = true;

    const open = async (login, canOpen) => {
      if (!canOpen) return;
      haptic();
      try { const r = await api('/twitch/open?login=' + encodeURIComponent(login), 'POST', 6000); if (!r?.ok) toast(tp(r?.error || 'The computer did not answer'), 'err'); }
      catch (_) { toast(tp('The computer did not answer'), 'err'); }
    };
    const row = (s, canOpen) => {
      const el = h(canOpen ? 'button' : 'div', 'tw-row',
        h('span', 'tw-dot'),
        h('span', 'tw-who', h('b', null, s.name), h('span', 'xw-sub', [s.game, s.startedAt ? shortDur(Date.now() - s.startedAt) : null].filter(Boolean).join(' · '))),
        h('span', 'tw-viewers', icon('user'), fmtViewers(s.viewers)));
      if (s.title) el.title = s.title;
      if (canOpen) { el.type = 'button'; el.onclick = () => open(s.login, canOpen); }
      return el;
    };

    const render = (s) => {
      if (!s || s.status === 'off' || s.status === 'expired' || (s.status === 'error' && !s.me)) {
        box.classList.add('xw-off'); me.replaceChildren(); list.replaceChildren();
        status.textContent = !s ? tp('Update the PhoneBox agent to use this widget') : tp(STATUS[s.status] || STATUS.error);
        return;
      }
      box.classList.remove('xw-off');
      status.textContent = s.status === 'error' ? tp(STATUS.error) : '';
      if (o.own !== false && s.me) {
        const m = s.me;
        const line = m.live
          ? [h('span', 'tw-live', tp('LIVE')), h('span', null, tpv('{n} viewers', { n: fmtViewers(m.viewers) })), m.startedAt ? h('span', 'xw-sub', shortDur(Date.now() - m.startedAt)) : null]
          : [h('span', 'xw-sub', tp('Offline')), m.followers != null ? h('span', 'xw-sub', tpv('{n} followers', { n: fmtViewers(m.followers) })) : null];
        const el = h(s.canOpen ? 'button' : 'div', 'tw-own' + (m.live ? ' on' : ''), h('b', null, m.name), ...line);
        if (s.canOpen) { el.type = 'button'; el.onclick = () => open(m.login, true); }
        me.replaceChildren(el);
      } else me.replaceChildren();
      const live = (s.live || []).slice(0, limit);
      list.replaceChildren(...(live.length ? live.map((x) => row(x, s.canOpen)) : [h('div', 'xw-sub tw-none', tp('No followed channel is live'))]));
    };

    const load = async () => {
      try { const s = await api('/twitch', 'GET', 15000); if (alive) render(s); return s?.status === 'ok'; }
      catch (e) { if (alive && e?.status === 404) render(null); return false; }
    };
    const poll = every(60_000, load, 20_000);
    return { update: poll, destroy() { alive = false; } };
  },
};
