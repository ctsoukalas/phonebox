// Hydration reminder: a daily water goal shown as a filling glass, one-tap glass sizes, and reminders between the hours and
// on the weekdays chosen in the widget's settings. A reminder buzzes (and can chime), wakes the screen from AOD and asks
// how much was drunk, with snooze and skip, on whatever page is showing. With "Wait the full interval after each drink"
// the next reminder counts from the last drink, so drinking early pushes it back. Kept on this phone only: nothing goes to
// the computer. Amounts are stored in ml and shown in the widget's unit. Translations: hydration-i18n.js.
import { LOCALE, PREVIEW, alarmWake, buzz, chime, fmtClock, h, haptic, icon, store, tp, tpv } from '../main.js';
import { W } from '../registry.js';
import { dayKey, daysBefore } from './habits.js';

const OZ = 29.5735;
const MINUTE = 60_000;
const SNOOZE_MIN = 10;
const LATE = 30 * MINUTE;   // a reminder missed by more than this (phone off, app closed) is dropped, not shown late
const ASK_OPEN = 5 * MINUTE; // the question closes by itself after this, as a skip
const KEEP_DAYS = 60;

/** "HH:MM" (or "H", "H.MM", "HhMM") as minutes after midnight; 24:00 only where `end`; else the fallback. */
export function parseHm(text, fallback, end = false) {
  const m = /^\s*(\d{1,2})(?:\s*[:.h]\s*(\d{2}))?\s*$/i.exec(String(text ?? ''));
  if (!m) return fallback;
  const hh = +m[1], mm = m[2] === undefined ? 0 : +m[2];
  if (mm > 59 || hh > 24 || (hh === 24 && (mm > 0 || !end))) return fallback;
  return hh * 60 + mm;
}

/** The reminder plan read from the widget's options, with defaults for anything missing or wrong. */
export function planOf(o) {
  const every = Math.round(Number(o.every));
  const days = Array.isArray(o.days) ? o.days.map(Number).filter((d) => d >= 1 && d <= 7) : [1, 2, 3, 4, 5, 6, 7];
  return {
    remind: o.remind !== false,
    from: parseHm(o.from, 9 * 60),
    until: parseHm(o.until, 21 * 60, true),
    every: Number.isFinite(every) ? Math.min(240, Math.max(15, every)) : 60,
    days: new Set(days),
    smart: o.smart !== false,
    stopAtGoal: o.stopAtGoal !== false,
  };
}

const isoDay = (d) => d.getDay() || 7; // Monday 1 … Sunday 7

/**
 * When the next reminder is due (ms), at or after `after`, or null when there is none in the next week.
 * `last` is when the interval counts from (the last drink or reminder) in smart mode; without smart mode reminders fall
 * on fixed times: the start of the window and every interval after it. `skipDay(date)` drops a day (goal reached).
 * A window whose end is not after its start runs past midnight.
 */
export function nextReminder(after, p, { last = 0, skipDay = () => false } = {}) {
  if (!p.remind || !p.days.size) return null;
  const every = p.every * MINUTE;
  const base = new Date(after);
  for (let d = -1; d <= 8; d++) {
    const y = base.getFullYear(), mo = base.getMonth(), da = base.getDate() + d;
    const day = new Date(y, mo, da);
    if (!p.days.has(isoDay(day)) || skipDay(day)) continue;
    const start = new Date(y, mo, da, 0, p.from).getTime();
    const end = p.until > p.from ? new Date(y, mo, da, 0, p.until).getTime() : new Date(y, mo, da + 1, 0, p.until).getTime();
    if (end < after) continue;
    let t;
    if (p.smart && last) t = Math.max(start, last + every, after);
    else t = start + Math.max(0, Math.ceil((after - start) / every)) * every;
    if (t <= end) return t;
  }
  return null;
}

/** Days in a row that reached the goal, up to today, or up to yesterday while today has not reached it yet. */
export function goalStreak(totals, goal, today = new Date()) {
  const met = (d) => (totals[dayKey(d)] || 0) >= goal;
  let start = met(today) ? 0 : 1, n = 0;
  while (n < 3650 && met(daysBefore(today, start + n))) n++;
  return n;
}

/** Glass sizes from the option (one per line or comma separated), positive, without repeats, at most 5. */
export function cupList(lines, fallback) {
  const src = Array.isArray(lines) ? lines : String(lines ?? '').split(/[,\n]/);
  const out = [];
  for (const s of src) {
    const n = Number(String(s).trim().replace(',', '.'));
    if (n > 0 && n <= 5000 && !out.includes(n)) out.push(n);
  }
  return (out.length ? out : fallback).slice(0, 5);
}

// One question at a time for the whole panel, drawn over every page. Its answer goes to the widget mounted now under the
// same key: a layout rebuilt while it is open (a settings change) makes new widgets, and the old one must not save.
let ask = null;
const live = new Map();
function closeAsk(how) {
  if (!ask) return;
  const a = ask;
  ask = null;
  clearTimeout(a.timer);
  a.el.remove();
  if (how) a.on(how);
}

function openAsk({ title, line, cups, label, on }) {
  closeAsk('skip');
  const el = h('div', 'hyd-ask');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  const head = h('div', 'hyd-ask-title', icon('droplet'), h('span', null, title));
  const cupRow = h('div', 'hyd-ask-cups', ...cups.map((c) => {
    const b = h('button', 'hyd-cup', label(c));
    b.type = 'button';
    b.onclick = () => { haptic(); closeAsk({ drink: c }); };
    return b;
  }));
  const snooze = h('button', 'hyd-ask-btn', icon('bell-off'), h('span', null, tpv('Snooze {n} min', { n: SNOOZE_MIN })));
  const skip = h('button', 'hyd-ask-btn', h('span', null, tp('Skip')));
  snooze.type = skip.type = 'button';
  snooze.onclick = () => { haptic(); closeAsk('snooze'); };
  skip.onclick = () => { haptic(); closeAsk('skip'); };
  const card = h('div', 'hyd-ask-card', head, h('div', 'hyd-ask-line', line), h('div', 'hyd-ask-q', tp('How much did you drink?')), cupRow,
    h('div', 'hyd-ask-actions', snooze, skip));
  el.append(card);
  el.onclick = (e) => { if (e.target === el) closeAsk('skip'); };
  document.body.append(el);
  ask = { el, on, timer: setTimeout(() => closeAsk('skip'), ASK_OPEN) };
  cupRow.querySelector('button')?.focus({ preventScroll: true });
}

W.hydration = {
  needs: ['tick'],
  always: true, // a reminder goes off on whatever page is showing
  create(box, { o, page, w }) {
    box.classList.add('xw', 'hyd');
    const oz = o.unit === 'oz';
    // with ounces chosen and the goal or glass sizes still at their ml defaults, the ounce defaults are meant
    const mlCups = String(cupList(o.cups, [])) === '150,250,330,500';
    const goalIn = oz && Number(o.goal) === 2000 ? 0 : Number(o.goal);
    const goalMl = Math.round((goalIn > 0 ? Math.min(oz ? 700 : 20_000, goalIn) : oz ? 68 : 2000) * (oz ? OZ : 1));
    const cups = oz && mlCups ? [8, 12, 16, 20] : cupList(o.cups, oz ? [8, 12, 16, 20] : [150, 250, 330, 500]);
    const p = planOf(o);
    const key = 'hydration:' + page.id + '/' + w.id;
    const num = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: oz ? 1 : 0 });
    const unit = oz ? 'fl oz' : 'ml';
    const show = (ml) => num.format(oz ? ml / OZ : ml);
    const amount = (ml) => show(ml) + ' ' + unit;
    const toMl = (n) => Math.round(oz ? n * OZ : n);
    const sig = JSON.stringify([p.remind, p.from, p.until, p.every, [...p.days], p.smart, p.stopAtGoal, goalMl]);

    // log: day → [[time, ml], …]; due: the next reminder; anchor: what the smart interval counts from
    let state = PREVIEW ? null : store.get(key, null);
    if (!state || typeof state !== 'object' || typeof state.log !== 'object' || !state.log) state = { log: {}, due: null, sig: '', anchor: 0 };
    if (PREVIEW) {
      const now = new Date();
      const at = (hh, mm) => new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm).getTime();
      state.log[dayKey(now)] = [[at(8, 10), 250], [at(10, 40), 330], [at(12, 55), 500]];
      [1, 2, 3, 4, 5, 6].forEach((n, i) => { state.log[dayKey(daysBefore(now, n))] = [[0, [2100, 1800, 2300, 2000, 1500, 2050][i]]]; });
    }
    const save = () => { if (!PREVIEW) store.set(key, state); };
    const totalOf = (k) => (state.log[k] || []).reduce((s, e) => s + e[1], 0);
    const totals = () => Object.fromEntries(Object.keys(state.log).map((k) => [k, totalOf(k)]));
    const prune = () => {
      const oldest = dayKey(daysBefore(new Date(), KEEP_DAYS));
      for (const k of Object.keys(state.log)) if (k < oldest) delete state.log[k];
    };
    const skipDay = (d) => p.stopAtGoal && totalOf(dayKey(d)) >= goalMl;
    const plan = (now) => {
      state.due = nextReminder(now, p, { last: state.anchor || now, skipDay });
      state.sig = sig;
    };

    // the head, the glass with the figures beside it, the glass sizes, the week
    const next = h('span', 'xw-sub');
    const head = h('div', 'xw-head', icon('droplet'), h('span', 'xw-title', o.title || tp('Hydration')), next);
    head.hidden = o.hideTitle === true;
    const water = h('div', 'hyd-water');
    const pct = h('span', 'hyd-pct');
    const glass = h('button', 'hyd-glass', water, pct);
    glass.type = 'button';
    glass.setAttribute('aria-label', tp('Today'));
    const amt = h('div', 'hyd-amt'), left = h('div', 'hyd-left'), streakEl = h('div', 'hyd-streak');
    const main = h('div', 'hyd-main', glass, h('div', 'hyd-info', amt, left, streakEl));
    const undo = h('button', 'hyd-undo', icon('rotate-ccw'));
    undo.type = 'button';
    undo.setAttribute('aria-label', tp('Undo'));
    const cupRow = h('div', 'hyd-cups', ...cups.map((c) => {
      const b = h('button', 'hyd-cup', '+' + num.format(c));
      b.type = 'button';
      b.setAttribute('aria-label', '+' + num.format(c) + ' ' + unit);
      b.onclick = () => drink(toMl(c));
      return b;
    }), undo);
    const week = h('div', 'hyd-week');
    week.hidden = o.week === false;
    week.setAttribute('aria-label', tp('Last 7 days'));
    const sheet = h('div', 'hyd-sheet');
    sheet.hidden = true;
    // the glass and the glass sizes: stacked, or side by side in a short, wide widget (extras.css)
    box.append(head, h('div', 'hyd-body', main, cupRow), week, sheet);

    let shownDay = '', shownNext = '';
    const nextText = () => {
      if (!p.remind) return tp('Reminders are off');
      if (!state.due) return '';
      const d = new Date(state.due);
      const time = fmtClock(d.getHours(), d.getMinutes());
      const when = dayKey(d) === dayKey(new Date()) ? time
        : new Intl.DateTimeFormat(LOCALE, { weekday: 'short' }).format(d) + ' ' + time;
      return tpv('Next reminder: {time}', { time: when });
    };
    const render = () => {
      const now = new Date();
      shownDay = dayKey(now);
      const total = totalOf(shownDay);
      const share = Math.min(1, total / goalMl);
      water.style.setProperty('--lvl', (share * 100).toFixed(1) + '%');
      water.classList.toggle('empty', total <= 0);
      pct.textContent = Math.round((total / goalMl) * 100) + '%';
      box.classList.toggle('hyd-done', total >= goalMl);
      amt.replaceChildren(h('b', null, show(total)), ' / ' + amount(goalMl));
      left.textContent = total >= goalMl ? tp('Goal reached!') : tpv('{amount} to go', { amount: amount(goalMl - total) });
      const n = goalStreak(totals(), goalMl, now);
      streakEl.replaceChildren(...(n > 1 ? [icon('flame'), h('span', null, tpv('{n} days in a row', { n }))] : []));
      undo.disabled = !(state.log[shownDay] || []).length;
      shownNext = nextText();
      next.textContent = shownNext;
      if (!week.hidden) {
        const fmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'narrow' });
        week.replaceChildren(...[6, 5, 4, 3, 2, 1, 0].map((i) => {
          const d = daysBefore(now, i), t = totalOf(dayKey(d));
          const bar = h('div', 'hyd-bar' + (t >= goalMl ? ' met' : '') + (i === 0 ? ' today' : ''));
          bar.style.setProperty('--h', Math.min(100, (t / goalMl) * 100).toFixed(1) + '%');
          const col = h('div', 'hyd-day', h('div', 'hyd-track', bar), h('span', null, fmt.format(d)));
          col.title = d.toLocaleDateString(LOCALE) + ' · ' + amount(t);
          return col;
        }));
      }
      if (!sheet.hidden) drawSheet();
    };

    function drink(ml, at = Date.now()) {
      if (!(ml > 0)) return;
      haptic();
      const k = dayKey(new Date(at));
      (state.log[k] || (state.log[k] = [])).push([at, ml]);
      state.anchor = at;
      prune();
      if (!PREVIEW) plan(Date.now());
      save();
      render();
    }
    const removeAt = (k, i) => {
      haptic();
      const list = state.log[k] || [];
      list.splice(i, 1);
      if (!list.length) delete state.log[k];
      if (!PREVIEW) plan(Date.now());
      save();
      render();
    };
    undo.onclick = () => { const k = dayKey(new Date()); const list = state.log[k]; if (list?.length) removeAt(k, list.length - 1); };

    // the day's drinks with their times, each one removable, and a field for any other amount
    const other = h('input', 'hyd-other');
    other.type = 'number';
    other.inputMode = 'decimal';
    other.min = '0';
    other.step = 'any';
    other.placeholder = unit;
    other.setAttribute('aria-label', tp('Other amount'));
    const addBtn = h('button', 'hyd-cup', tp('Add'));
    addBtn.type = 'submit';
    const form = h('form', 'hyd-form', other, addBtn);
    form.onsubmit = (e) => {
      e.preventDefault();
      const n = Number(other.value);
      if (n > 0 && n <= (oz ? 170 : 5000)) { drink(toMl(n)); other.value = ''; }
    };
    const closeBtn = h('button', 'hyd-close', icon('x'));
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', tp('Close'));
    closeBtn.onclick = () => { haptic(); sheet.hidden = true; };
    const list = h('div', 'hyd-list');
    function drawSheet() {
      const k = dayKey(new Date());
      const entries = state.log[k] || [];
      list.replaceChildren(...(entries.length ? entries.map(([at, ml], i) => {
        const d = new Date(at);
        const del = h('button', 'hyd-del', icon('x'));
        del.type = 'button';
        del.setAttribute('aria-label', tp('Delete'));
        del.onclick = () => removeAt(k, i);
        return h('div', 'hyd-entry', h('span', 'hyd-time', at ? fmtClock(d.getHours(), d.getMinutes()) : ''), h('b', null, amount(ml)), del);
      }).reverse() : [h('div', 'xw-status', tp('Nothing logged yet today'))]));
    }
    sheet.append(h('div', 'hyd-sheet-head', h('span', null, tp('Today')), closeBtn), list, form);
    glass.onclick = () => { haptic(); sheet.hidden = !sheet.hidden; if (!sheet.hidden) drawSheet(); };

    const remind = (now) => {
      state.anchor = now;
      plan(now);
      save();
      alarmWake();
      if (o.vibrate !== false) buzz('0,180,110,180,110,320');
      if (o.sound === true) chime(o.soundVolume, 'dingdong');
      if (o.ask === false) { render(); return; }
      const total = totalOf(dayKey(new Date(now)));
      openAsk({
        title: tp('Time to drink water'),
        line: tpv('You have had {amount} of {goal} today', { amount: amount(total), goal: amount(goalMl) }),
        cups,
        label: (c) => '+' + num.format(c) + ' ' + unit,
        on: (how) => {
          const w = live.get(key);
          if (how?.drink) w?.drink(how.drink);
          else if (how === 'snooze') w?.snooze();
        },
      });
      render();
    };

    const self = {
      drink: (c) => drink(toMl(c)),
      snooze: () => { state.due = Date.now() + SNOOZE_MIN * MINUTE; save(); render(); },
    };
    if (!PREVIEW) live.set(key, self);
    if (!PREVIEW) {
      prune();
      // settings changed (or the first start): count from now, so a new plan never fires at once
      if (state.sig !== sig || (state.due && Date.now() - state.due > LATE)) { state.anchor = Date.now(); plan(Date.now()); save(); }
      else if (!state.due && p.remind) { plan(Date.now()); save(); }
    }
    render();

    return {
      update() {
        const now = Date.now();
        if (!PREVIEW && state.due && now >= state.due) {
          if (now - state.due > LATE) { state.anchor = now; plan(now); save(); render(); }
          else remind(now);
          return;
        }
        // a new day (the glass empties at midnight) or a reminder moved to another day
        if (dayKey(new Date(now)) !== shownDay || nextText() !== shownNext) render();
      },
      destroy() { if (live.get(key) === self) live.delete(key); },
    };
  },
};
