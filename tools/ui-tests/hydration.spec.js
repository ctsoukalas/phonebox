const { test, expect } = require('@playwright/test');

// The Hydration reminder (widgets/hydration.js): its schedule, logging drinks, and a reminder that asks how much was drunk.
// The panel runs against the demo's stand-in agent; reminders are tested on Playwright's clock.
async function show(page, options = {}, { at = null, language = 'en', seed = null } = {}) {
  if (at) await page.clock.install({ time: at });
  await page.goto('/panel/style.css');
  await page.evaluate(({ options, language, seed }) => {
    localStorage.clear();
    localStorage.setItem('pb-demo-config', JSON.stringify({ night: { enabled: false }, shortcuts: [], display: { language },
      pages: [{ id: 'water', title: 'Water', widgets: [{ id: 'hy', type: 'hydration', x: 0, y: 0, w: 6, h: 6, options }] }] }));
    if (seed) localStorage.setItem('hydration:water/hy', JSON.stringify(seed));
  }, { options, language, seed });
  await page.goto('/panel/');
  await expect(page.locator('.hyd')).toBeVisible();
}

test('the schedule: fixed times, smart interval, days, goal and windows past midnight', async ({ page }) => {
  await page.goto('/panel/');
  const out = await page.evaluate(async () => {
    const m = await import('/panel/widgets/hydration.js');
    const at = (d, hh, mm = 0) => new Date(2026, 11, d, hh, mm).getTime(); // 14 December 2026 is a Monday
    const hm = (t) => { const d = new Date(t); return t == null ? null : `${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const plan = (o) => m.planOf({ from: '09:00', until: '21:00', every: 60, ...o });
    return {
      parse: [m.parseHm('7:30', -1), m.parseHm('07.45', -1), m.parseHm('22', -1), m.parseHm('24:00', -1, true), m.parseHm('24:00', -1), m.parseHm('9:75', -1), m.parseHm('x', -1)],
      fixed: hm(m.nextReminder(at(14, 10, 20), plan({ smart: false }))),
      beforeStart: hm(m.nextReminder(at(14, 6, 0), plan({ smart: false }))),
      afterEnd: hm(m.nextReminder(at(14, 21, 30), plan({ smart: false }))),
      smart: hm(m.nextReminder(at(14, 10, 20), plan({}), { last: at(14, 10, 5) })),
      smartLate: hm(m.nextReminder(at(14, 20, 40), plan({}), { last: at(14, 20, 30) })),
      weekend: hm(m.nextReminder(at(18, 21, 30), plan({ smart: false, days: ['1', '2', '3', '4', '5'] }))),
      goal: hm(m.nextReminder(at(14, 12, 0), plan({ smart: false }), { skipDay: (d) => d.getDate() === 14 })),
      overnight: hm(m.nextReminder(at(15, 1, 10), plan({ from: '22:00', until: '02:00', smart: false }))),
      off: m.nextReminder(at(14, 12, 0), plan({ remind: false })),
      every: [m.planOf({ every: 5 }).every, m.planOf({ every: 999 }).every, m.planOf({}).every],
      cups: [m.cupList(['250', 'x', '250', '500'], [1]), m.cupList('', [150, 250]), m.cupList('0.5\n12.5', [])],
      streak: m.goalStreak({ '2026-12-13': 2000, '2026-12-12': 2100, '2026-12-11': 900 }, 2000, new Date(2026, 11, 14, 9)),
    };
  });
  expect(out.parse).toEqual([450, 465, 1320, 1440, -1, -1, -1]);
  expect(out.fixed).toBe('14 11:00');
  expect(out.beforeStart).toBe('14 9:00');
  expect(out.afterEnd).toBe('15 9:00');
  expect(out.smart).toBe('14 11:05');
  expect(out.smartLate).toBe('15 9:00'); // 21:30 is past the window
  expect(out.weekend).toBe('21 9:00'); // Friday evening → Monday
  expect(out.goal).toBe('15 9:00');
  expect(out.overnight).toBe('15 2:00');
  expect(out.off).toBeNull();
  expect(out.every).toEqual([15, 240, 60]);
  expect(out.cups).toEqual([[250, 500], [150, 250], [0.5, 12.5]]);
  expect(out.streak).toBe(2);
});

test('glass sizes log a drink, undo takes it back, and the day list deletes one', async ({ page }) => {
  await show(page, { goal: 1000, remind: false });
  const box = page.locator('.hyd');
  await expect(box.locator('.hyd-pct')).toHaveText('0%');
  await expect(box.locator('.xw-sub')).toHaveText('Reminders are off');
  await box.getByRole('button', { name: '+250 ml' }).click();
  await box.getByRole('button', { name: '+500 ml' }).click();
  await expect(box.locator('.hyd-amt')).toHaveText('750 / 1,000 ml');
  await expect(box.locator('.hyd-left')).toHaveText('250 ml to go');
  await box.getByRole('button', { name: 'Undo' }).click();
  await expect(box.locator('.hyd-amt')).toHaveText('250 / 1,000 ml');
  await box.getByRole('button', { name: '+500 ml' }).click();
  await box.getByRole('button', { name: '+250 ml' }).click();
  await expect(box.locator('.hyd-left')).toHaveText('Goal reached!');
  await expect(box).toHaveClass(/hyd-done/);
  await expect(box.locator('.hyd-streak')).toBeHidden(); // a streak starts at two days

  await box.locator('.hyd-glass').click();
  await expect(box.locator('.hyd-entry')).toHaveCount(3);
  await box.locator('.hyd-entry').first().getByRole('button', { name: 'Delete' }).click(); // the newest, 250 ml
  await expect(box.locator('.hyd-entry')).toHaveCount(2);
  await box.getByRole('spinbutton', { name: 'Other amount' }).fill('125');
  await box.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(box.locator('.hyd-amt')).toHaveText('875 / 1,000 ml');
  await box.getByRole('button', { name: 'Close' }).click();
  await expect(box.locator('.hyd-sheet')).toBeHidden();

  await page.reload(); // kept on the phone
  await expect(page.locator('.hyd-amt')).toHaveText('875 / 1,000 ml');
});

test('a reminder asks how much was drunk, logs the answer and counts the next one from it', async ({ page }) => {
  // Monday 14 December 2026, 09:00; reminders from 10:00 every hour (a first start counts the hour from now)
  await show(page, { goal: 2000, from: '10:00', until: '20:00', every: 60 }, { at: new Date(2026, 11, 14, 9, 0) });
  const box = page.locator('.hyd');
  await expect(box.locator('.xw-sub')).toHaveText(/^Next reminder: 10:00/);
  await page.clock.runFor(60 * 60_000 + 1500);
  const ask = page.locator('.hyd-ask');
  await expect(ask).toBeVisible();
  await expect(ask).toContainText('Time to drink water');
  await expect(ask).toContainText('You have had 0 ml of 2,000 ml today');
  await ask.getByRole('button', { name: '+330 ml' }).click();
  await expect(ask).toBeHidden();
  await expect(box.locator('.hyd-amt')).toHaveText('330 / 2,000 ml');
  await expect(box.locator('.xw-sub')).toHaveText(/^Next reminder: 11:00/);

  // snooze moves it ten minutes; skip just closes it
  await page.clock.runFor(61 * 60_000);
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Snooze 10 min' }).click();
  await expect(ask).toBeHidden();
  await expect(box.locator('.xw-sub')).toHaveText(/^Next reminder: 11:1\d/);
  await page.clock.runFor(11 * 60_000);
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Skip' }).click();
  await expect(ask).toBeHidden();
  await expect(box.locator('.hyd-amt')).toHaveText('330 / 2,000 ml');
});

test('reminders keep to the chosen days', async ({ page }) => {
  // Monday 14 December 2026 at noon, reminders on Wednesdays only
  await show(page, { from: '09:00', until: '18:00', every: 60, days: ['3'] }, { at: new Date(2026, 11, 14, 12, 0) });
  await expect(page.locator('.hyd .xw-sub')).toHaveText(/^Next reminder: \S+ 0?9:00/);
});

test('reminders stop for the day once the goal is reached', async ({ page }) => {
  // every day, goal 500: a drink that reaches it moves the next reminder to tomorrow
  await show(page, { goal: 500, from: '09:00', until: '18:00', every: 60 }, { at: new Date(2026, 11, 14, 12, 0) });
  const box = page.locator('.hyd');
  await expect(box.locator('.xw-sub')).toHaveText(/^Next reminder: 1[23]:00/);
  await box.getByRole('button', { name: '+500 ml' }).click();
  await expect(box.locator('.xw-sub')).toHaveText(/^Next reminder: \S+ 0?9:00/);
});

test('ounces, the week and the translation', async ({ page }) => {
  await show(page, { unit: 'oz', remind: false });
  const box = page.locator('.hyd');
  await expect(box.locator('.hyd-amt')).toHaveText('0 / 68 fl oz');
  await expect(box.getByRole('button', { name: '+12 fl oz' })).toBeVisible();
  await expect(box.locator('.hyd-day')).toHaveCount(7);

  await show(page, { remind: false }, { language: 'el' });
  await expect(page.locator('.hyd .xw-title')).toHaveText('Ενυδάτωση');
  await expect(page.locator('.hyd .xw-sub')).toHaveText('Οι υπενθυμίσεις είναι απενεργοποιημένες');
});

test('a short, wide widget (12 × 2) keeps the glass sizes beside the glass, so a drink can be logged at any time', async ({ page }) => {
  await page.setViewportSize({ width: 914, height: 411 }); // a phone in landscape
  await page.goto('/panel/style.css');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('pb-demo-config', JSON.stringify({ night: { enabled: false }, shortcuts: [], display: { language: 'en' },
      pages: [{ id: 'water', title: 'Water', widgets: [{ id: 'hy', type: 'hydration', x: 0, y: 4, w: 12, h: 2, options: { goal: 1000, remind: false } }] }] }));
  });
  await page.goto('/panel/');
  const box = page.locator('.hyd');
  await expect(box).toBeVisible();
  const cups = box.locator('.hyd-cups');
  await expect(cups).toBeVisible();
  const glass = await box.locator('.hyd-glass').boundingBox(), row = await cups.boundingBox();
  expect(row.x).toBeGreaterThan(glass.x + glass.width); // beside the glass, not under it
  if (process.env.HYD_SHOT) await box.screenshot({ path: process.env.HYD_SHOT });
  await cups.getByRole('button', { name: '+250 ml' }).click();
  await expect(box.locator('.hyd-pct')).toHaveText('25%');
});
