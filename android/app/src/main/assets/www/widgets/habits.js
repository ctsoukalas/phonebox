// Habit tracker: a row of days for each habit in the widget's settings, ticked by a tap, with the current streak. Kept on
// this phone only (like Water intake): nothing goes to the computer. A day is the phone's own local date. Translations:
// extras-i18n.js.
import { PREVIEW, h, haptic, icon, store, tp, tpv } from '../main.js';
import { W } from '../registry.js';

/** The habits named in the option: comma or line separated, trimmed, without repeats, at most 8. */
export function habitList(text) {
  const seen = new Set();
  return String(text ?? '').split(/[,\n]/).map((s) => s.trim()).filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase())).slice(0, 8);
}

/** A local date as YYYY-MM-DD. */
export function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The local day `n` days before `d`. */
export function daysBefore(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - n); return x; }

/** Days in a row up to today, or up to yesterday while today is not ticked yet (the streak is not lost until the day ends). */
export function streak(done, today = new Date()) {
  const set = new Set(done);
  let start = set.has(dayKey(today)) ? 0 : 1, n = 0;
  while (set.has(dayKey(daysBefore(today, start + n)))) n++;
  return n;
}

W.habits = {
  needs: ['tick'],
  create(box, { o, page, w }) {
    box.classList.add('xw', 'habits');
    const names = habitList(o.habits ?? 'Exercise, Read, Meditate');
    const days = [7, 14, 21, 28].includes(+o.days) ? +o.days : 14;
    const key = 'habits:' + page.id + '/' + w.id;
    // a habit's ticked days: a list of YYYY-MM-DD, only the last 400 kept
    let data = PREVIEW ? {} : store.get(key, {}) || {};
    const count = h('span', 'xw-sub');
    const head = h('div', 'xw-head', icon('flame'), h('span', 'xw-title', o.title || tp('Habits')), count);
    head.hidden = o.hideTitle === true;
    const grid = h('div', 'habits-grid');
    grid.style.setProperty('--days', String(days));
    box.append(head, grid);
    let shownDay = '';

    const save = () => { if (!PREVIEW) store.set(key, data); };
    const toggle = (name, day) => {
      haptic();
      const list = new Set(data[name] || []);
      if (list.has(day)) list.delete(day); else list.add(day);
      data[name] = [...list].sort().slice(-400);
      save();
      render();
    };

    const render = () => {
      const today = new Date();
      shownDay = dayKey(today);
      if (!names.length) { grid.replaceChildren(h('div', 'xw-status', tp('Add habits in the widget settings'))); count.textContent = ''; return; }
      let doneToday = 0;
      const rows = names.map((name) => {
        const done = new Set(data[name] || []);
        if (done.has(shownDay)) doneToday++;
        const n = streak(done, today);
        const cells = [];
        for (let i = days - 1; i >= 0; i--) {
          const d = daysBefore(today, i), k = dayKey(d);
          const c = h('button', 'habits-day' + (done.has(k) ? ' on' : '') + (i === 0 ? ' today' : ''));
          c.type = 'button';
          c.setAttribute('aria-pressed', String(done.has(k)));
          c.setAttribute('aria-label', name + ' · ' + d.toLocaleDateString());
          c.onclick = () => toggle(name, k);
          cells.push(c);
        }
        return h('div', 'habits-row', h('div', 'habits-name', h('span', null, name), n > 0 ? h('span', 'habits-streak', icon('flame'), String(n)) : null),
          h('div', 'habits-days', ...cells));
      });
      count.textContent = tpv('{done} of {all} today', { done: doneToday, all: names.length });
      grid.replaceChildren(...rows);
    };
    render();
    // a new day while the panel stays open: the columns move on at midnight
    return { update() { if (dayKey(new Date()) !== shownDay) render(); } };
  },
};
