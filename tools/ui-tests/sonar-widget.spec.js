const { test, expect } = require('@playwright/test');

// The Sonar Mixer widget: SteelSeries Sonar's channels and ChatMix over /api/controls/command/sonar (SonarMixer.cs).
// The demo's Sonar is in Classic mode with Aux turned off; __demoSonar switches it to Streamer mode or offline.
// Like the other widgets that change the computer, the phone may change Sonar only with the widget's "control" option.
async function show(page, { control = true, sonar = '', options = {}, w = 12, h = 6 } = {}) {
  await page.addInitScript((s) => { window.__demoSonar = s; }, sonar);
  await page.goto('/panel/style.css');
  await page.evaluate(([opts, w, h]) => {
    localStorage.clear();
    localStorage.setItem('pb-demo-config', JSON.stringify({ night: { enabled: false }, shortcuts: [], display: { language: 'en' },
      pages: [{ id: 'controls', title: 'Controls', widgets: [{ id: 'sonar', type: 'sonar-mixer', x: 0, y: 0, w, h, options: opts }] }] }));
  }, [{ ...(control ? { control: true } : {}), ...options }, w, h]);
  await page.goto('/panel/');
}
const state = (page) => page.evaluate(async () => (await (await fetch('/agent/api/controls/state')).json()).sonar);
const command = (page, query) => page.evaluate(async (q) => (await fetch('/agent/api/controls/command/sonar?' + q, { method: 'POST' })).json(), query);
const box = (page) => page.locator('.sonar-mixer');

test('Classic mode shows a fader and a mute button per channel, without the channel Sonar has off', async ({ page }) => {
  await show(page);
  await expect(box(page).getByText('Classic', { exact: true })).toBeVisible();
  for (const name of ['Master', 'Game', 'Chat', 'Media', 'Mic']) await expect(box(page).getByRole('slider', { name: name + ' volume' })).toBeVisible();
  await expect(box(page).getByRole('slider', { name: 'Aux volume' })).toHaveCount(0); // turned off in Sonar
  await expect(box(page).getByRole('button', { name: 'Mute' })).toHaveCount(5);
  await expect(box(page).getByRole('slider', { name: 'ChatMix' })).toBeVisible();
});

test('a fader, a mute button and ChatMix change Sonar', async ({ page }) => {
  await show(page);
  const media = box(page).getByRole('slider', { name: 'Media volume' });
  await expect(media).toHaveValue('30');
  await media.focus(); await media.press('ArrowRight'); await media.press('ArrowRight'); await media.blur();
  await expect.poll(async () => (await state(page)).channels.find(c => c.id === 'media').volume).toBe(32);
  const muteGame = box(page).getByRole('button', { name: 'Mute Game' });
  await muteGame.click();
  await expect.poll(async () => (await state(page)).channels.find(c => c.id === 'game').muted).toBe(true);
  await expect(muteGame).toHaveAttribute('aria-pressed', 'true');
  const chat = box(page).getByRole('slider', { name: 'ChatMix' });
  await chat.focus(); await chat.press('ArrowLeft'); await chat.blur();
  await expect.poll(async () => (await state(page)).chatMix).toBe(-1);
});

test('Streamer mode shows the monitoring mix, or the streaming mix when picked, with ChatMix', async ({ page }) => {
  await show(page, { sonar: 'stream' });
  await expect(box(page).getByText(/Streamer · Monitoring/)).toBeVisible();
  await expect(box(page).getByRole('slider', { name: /volume$/ })).toHaveCount(5);
  await expect(box(page).getByRole('slider', { name: 'ChatMix' })).toBeVisible();
  expect((await command(page, 'op=chatmix&value=20')).ok).toBe(true);
  const r = await command(page, 'op=volume&id=monitoring/game&value=40');
  expect(r.ok).toBe(true);
  expect((await command(page, 'op=volume&id=classic/game&value=40')).ok).toBe(false); // not the mode Sonar is in
});

test('the streaming mix hides the channels the stream does not get', async ({ page }) => {
  await show(page, { sonar: 'stream', options: { mix: 'streaming' } });
  await expect(box(page).getByText(/Streamer · Streaming/)).toBeVisible();
  await expect(box(page).getByRole('slider', { name: /volume$/ })).toHaveCount(4);
  await expect(box(page).getByRole('slider', { name: 'Game volume' })).toHaveCount(0);
});

test('Sonar not running shows "Sonar offline" and the reason', async ({ page }) => {
  await show(page, { sonar: 'offline' });
  await expect(box(page).getByText('Sonar offline · SteelSeries GG is not running')).toBeVisible();
  await expect(box(page).getByRole('slider')).toHaveCount(0);
});

test('without the control option the faders are read-only and the agent refuses changes', async ({ page }) => {
  await show(page, { control: false });
  await expect(box(page).getByText(/Read only/)).toBeVisible();
  await expect(box(page).getByRole('slider', { name: 'Media volume' })).toBeDisabled();
  await expect(box(page).getByRole('button', { name: 'Mute' }).first()).toBeDisabled();
  for (const q of ['op=volume&id=classic/media&value=90', 'op=mute&id=classic/game&muted=true', 'op=chatmix&value=50']) {
    expect((await command(page, q)).ok, q).toBe(false);
  }
  expect((await state(page)).channels.find(c => c.id === 'media').volume).toBe(30);
});

test('a small widget keeps every fader on screen', async ({ page }) => {
  await show(page, { w: 4, h: 3 });
  const sliders = box(page).getByRole('slider', { name: /volume$/ });
  await expect(sliders).toHaveCount(5);
  const outer = await box(page).boundingBox();
  for (const s of await sliders.all()) {
    const b = await s.boundingBox();
    expect(b.x + b.width).toBeLessThanOrEqual(outer.x + outer.width + 1);
    expect(b.y + b.height).toBeLessThanOrEqual(outer.y + outer.height + 1);
  }
});

test('a fader sends while the finger is still moving, not only when it lets go', async ({ page }) => {
  await show(page);
  const media = box(page).getByRole('slider', { name: 'Media volume' });
  const b = await media.boundingBox();
  const x = b.x + b.width / 2;
  // the thumb at 30 % from the bottom; press it and drag up without letting go
  await page.mouse.move(x, b.y + b.height * 0.7);
  await page.mouse.down();
  await page.mouse.move(x, b.y + b.height * 0.4, { steps: 6 });
  await expect.poll(async () => (await state(page)).channels.find(c => c.id === 'media').volume).toBeGreaterThan(45);
  const during = (await state(page)).channels.find(c => c.id === 'media').volume;
  await page.mouse.move(x, b.y + b.height * 0.15, { steps: 6 });
  await expect.poll(async () => (await state(page)).channels.find(c => c.id === 'media').volume).toBeGreaterThan(during);
  await page.mouse.up();
});

test('a channel Sonar has not added is left out in Streamer mode too', async ({ page }) => {
  await show(page, { sonar: 'stream' });
  await expect(box(page).getByRole('slider', { name: 'Aux volume' })).toHaveCount(0);
});

// The opt-in lives in Control Deck › Audio integration, added by extras-settings.js (settings.html's line stays upstream's)
test('the Sonar opt-in shows in Audio integration, saves, and comes back after a redraw', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto('/settings/#general');
  await expect(page.locator('[data-bind="ping.host"]')).toBeVisible();
  const box = page.locator('#controlSettings #xSonarOptIn');
  await page.locator('#controlSettings summary').filter({ hasText: 'Audio integration' }).click();
  await expect(box).toBeVisible();
  await expect(box).toHaveCount(1);
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(page.locator('#save')).toBeEnabled();
  await page.keyboard.press('Control+s');
  await expect(page.locator('#save')).toBeDisabled();
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem('pb-demo-config')))).controls.sonar).toBe(true);
  await page.reload();
  await page.locator('#controlSettings summary').filter({ hasText: 'Audio integration' }).click();
  await expect(box).toBeChecked();
  await expect(box).toHaveCount(1);
});
