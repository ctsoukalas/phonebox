const { test, expect } = require('@playwright/test');

// This fork's widgets against the demo's stand-in agent (tools/pages/demo.js › extrasDemo): Game performance, Display
// modes, Speed test, Twitch and the Habit tracker, and their two settings cards.
async function show(page, widgets, { init = null } = {}) {
  if (init) await page.addInitScript(init);
  await page.goto('/panel/style.css');
  await page.evaluate((ws) => {
    localStorage.clear();
    localStorage.setItem('pb-demo-config', JSON.stringify({ night: { enabled: false }, shortcuts: [], display: { language: 'en' },
      pages: [{ id: 'extras', title: 'Extras', widgets: ws }] }));
  }, widgets);
  await page.goto('/panel/');
}
const widget = (id, type, options = {}, w = 6, h = 6, x = 0) => ({ id, type, x, y: 0, w, h, options });

test('Game performance shows the game, its frame rate, 1% low and frame time', async ({ page }) => {
  await show(page, [widget('gp', 'game-perf')]);
  const box = page.locator('.gperf');
  await expect(box.getByText('Starfall')).toBeVisible();
  await expect(box.locator('.gperf-fps')).toHaveText(/^\d{3}$|^\d{2}\.\d$/);
  await expect(box.getByText('1% low')).toBeVisible();
  await expect(box.getByText(/\d+\.\d ms/)).toBeVisible();
  await expect(box.locator('.gperf-chart')).toBeVisible();
});

test('Game performance explains why it has nothing to show', async ({ page }) => {
  await show(page, [widget('gp', 'game-perf')], { init: () => { window.__demoGamePerf = 'denied'; } });
  await expect(page.locator('.gperf')).toContainText('Performance Log Users');
  await expect(page.locator('.gperf-fps')).toBeHidden();
});

test('Display modes are read only until the widget allows changes', async ({ page }) => {
  await show(page, [widget('dm', 'display-modes')]);
  const box = page.locator('.dmodes');
  await expect(box.getByText('LG ULTRAGEAR')).toBeVisible();
  await expect(box.getByText('Read only: allow changes in the widget settings')).toBeVisible();
  await expect(box.getByRole('button', { name: '120 Hz' })).toBeDisabled();
  await expect(box.getByRole('button', { name: /Night light/ })).toBeDisabled();
  const refused = await page.evaluate(async () => (await (await fetch('/agent/api/display-modes/set?what=nightlight&value=1', { method: 'POST' })).json()).ok);
  expect(refused).toBe(false);
});

test('Display modes switch Night light, HDR and the refresh rate', async ({ page }) => {
  await show(page, [widget('dm', 'display-modes', { control: true })]);
  const box = page.locator('.dmodes');
  const night = box.getByRole('button', { name: /Night light/ });
  await night.click();
  await expect(night).toHaveAttribute('aria-pressed', 'true');
  await box.getByRole('button', { name: '120 Hz' }).click();
  await expect(box.getByRole('button', { name: '120 Hz' })).toHaveAttribute('aria-pressed', 'true');
  await box.getByRole('button', { name: /HDR/ }).click();
  await expect(box.getByRole('button', { name: /HDR/ })).toHaveAttribute('aria-pressed', 'true');
  // the second display has no HDR and a single choice of rates: no HDR switch for it
  await expect(box.getByRole('button', { name: /HDR/ })).toHaveCount(1);
});

test('Speed test shows the last result and runs a new test', async ({ page }) => {
  await show(page, [widget('sp', 'speedtest')]);
  const box = page.locator('.spd');
  await expect(box.locator('.spd-value').first()).toHaveText('512');
  await box.getByRole('button', { name: 'Run test' }).click();
  await expect(box.locator('.spd-progress')).toBeVisible();
  await expect(box.locator('.spd-value').first()).toHaveText('497', { timeout: 15_000 });
  await expect(box.getByRole('button', { name: 'Run test' })).toBeVisible();
});

test('Twitch shows your channel and the live channels, most watched first', async ({ page }) => {
  await show(page, [widget('tw', 'twitch', { open: true })]);
  const box = page.locator('.tw');
  await expect(box.getByText('DeskPanel')).toBeVisible();
  await expect(box.getByText('1.3K followers')).toBeVisible();
  await expect(box.locator('.tw-row b')).toHaveText(['PixelHarbor', 'QuietSpeedrun', 'lofi_desk']);
  await expect(box.locator('.tw-viewers').first()).toHaveText('18K');
  await expect(box.locator('button.tw-row')).toHaveCount(3); // "open" is on: a tap opens the channel on the computer
});

test('the Habit tracker ticks a day, keeps the streak and remembers it', async ({ page }) => {
  await show(page, [widget('hb', 'habits', { habits: 'Run, Read', days: '7' }, 12, 4)]);
  const box = page.locator('.habits');
  await expect(box.locator('.habits-row')).toHaveCount(2);
  await expect(box.locator('.habits-row').first().locator('.habits-day')).toHaveCount(7);
  await expect(box.getByText('0 of 2 today')).toBeVisible();
  const today = box.locator('.habits-row').first().locator('.habits-day.today');
  await today.click();
  await expect(today).toHaveAttribute('aria-pressed', 'true');
  await expect(box.getByText('1 of 2 today')).toBeVisible();
  await expect(box.locator('.habits-streak').first()).toHaveText('1');
  await page.reload();
  await expect(page.locator('.habits-row').first().locator('.habits-day.today')).toHaveAttribute('aria-pressed', 'true');
});

test('the settings page has the PresentMon and Twitch cards, and connects Twitch with a code', async ({ page }) => {
  await page.goto('/settings/#s/connections/xgp');
  const gp = page.locator('#xgpCard');
  await expect(gp.locator('h3')).toHaveText('Game performance');
  await expect(page.locator('#xgpState')).toContainText('Found:');
  await page.goto('/settings/#s/connections/xtw');
  const tw = page.locator('#xtwCard');
  await expect(page.locator('#xtwState')).toHaveText('Connected as DeskPanel');
  await tw.getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.locator('#xtwState')).toHaveText('Not connected');
  await tw.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.locator('#xtwState')).toContainText('ABCD-EFGH');
  await expect(page.locator('#xtwState a')).toHaveAttribute('href', 'https://www.twitch.tv/activate');
  await expect(page.locator('#xtwState')).toHaveText('Connected as DeskPanel', { timeout: 10_000 });
});

test('the new widgets and cards are translated', async ({ page }) => {
  await show(page, [widget('gp', 'game-perf', {}, 4, 3), widget('sp', 'speedtest', {}, 4, 3, 4), widget('hb', 'habits', {}, 4, 3, 8)]);
  await page.evaluate(() => {
    const c = JSON.parse(localStorage.getItem('pb-demo-config'));
    c.display.language = 'el';
    localStorage.setItem('pb-demo-config', JSON.stringify(c));
  });
  await page.reload();
  await expect(page.locator('.gperf .xw-title')).toHaveText('Απόδοση παιχνιδιών');
  await expect(page.locator('.spd').getByRole('button', { name: 'Έναρξη τεστ' })).toBeVisible();
  await expect(page.locator('.habits .xw-sub')).toHaveText('0 από 3 σήμερα');
});
