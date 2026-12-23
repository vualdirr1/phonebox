// The Freebox widget: its seven views from /api/isp/freebox (the demo answers as the agent would, from a made-up box), what it
// says when something is missing, and Settings › Connections › Internet provider, where the box itself grants the access.
const { test, expect } = require('@playwright/test');

const config = (options = {}, { enabled = true, language = 'en', size = { w: 6, h: 6 } } = {}) => ({
  night: { enabled: false }, rules: [], shortcuts: [], display: { language }, isp: { freebox: { enabled } },
  pages: [{ id: 'one', title: 'One', widgets: [{ id: 'fb', type: 'freebox', x: 0, y: 0, ...size, options }] }],
});
async function open(page, cfg, at = '/panel/', paired = 'on') {
  await page.goto('/panel/');
  await page.evaluate(([c, p]) => { localStorage.clear(); localStorage.setItem('pb-demo-config', JSON.stringify(c)); localStorage.setItem('pb-demo-freebox', JSON.stringify(p)); }, [cfg, paired]);
  await page.goto(at);
  await page.reload();
}
const tile = (page) => page.locator('.w-freebox');

test('the overview shows both rates, the line, the devices and the box', async ({ page }) => {
  await open(page, config());
  await expect(tile(page).locator('.fb-state')).toHaveText('Connected');
  await expect(tile(page).locator('.fb-rate.down')).toContainText(/MB\/s.*of 625 MB\/s/);
  await expect(tile(page).locator('.fb-foot')).toContainText('Devices online: 7');
  await expect(tile(page).locator('.fb-foot')).toContainText('58°C');
  await expect(tile(page).locator('.fb-plot path')).toHaveCount(2, { timeout: 12_000 }); // from the second reading on
});

test('the public addresses show only with the option', async ({ page }) => {
  await open(page, config({ show: 'connection' }));
  await expect(tile(page)).toContainText('Light received-17.4 dBm');
  await expect(tile(page)).not.toContainText('203.0.113.42');
  await open(page, config({ show: 'connection', ip: true }));
  await expect(tile(page)).toContainText('203.0.113.42');
});

test('the devices show their own rates, and those that left only on demand', async ({ page }) => {
  await open(page, config({ show: 'devices' }));
  await expect(tile(page).locator('.fb-row')).toHaveCount(7);
  await expect(tile(page).locator('.fb-row').filter({ hasText: 'Living room TV' })).toContainText(/Wi-Fi · -52 dBm.*↓ .*MB\/s/);
  await open(page, config({ show: 'devices', offline: true }));
  await expect(tile(page).locator('.fb-row.gone')).toHaveCount(2);
});

test('ports, Wi-Fi, system and history', async ({ page }) => {
  await open(page, config({ show: 'ports' }));
  await expect(tile(page).locator('.fb-row')).toHaveCount(4);
  await expect(tile(page).locator('.fb-row').nth(1)).toContainText('1 Gbps · NAS · Errors: 3');
  await expect(tile(page).locator('.fb-row').nth(3)).toContainText('Nothing connected');
  await open(page, config({ show: 'wifi' }));
  await expect(tile(page).locator('.fb-band').nth(1)).toContainText('Channel 44 · 160 MHz · 12% busy');
  await expect(tile(page).locator('.fb-usage i.on')).toHaveCount(2);
  await open(page, config({ show: 'system' }));
  await expect(tile(page)).toContainText('Freebox Pop');
  await expect(tile(page)).toContainText('1,620 rpm');
  for (const [history, lines] of [['net', 2], ['ports', 4], ['temp', 2]]) {
    await open(page, config({ show: 'history', history, period: 'week' }));
    await expect(tile(page).locator('.fb-plot path')).toHaveCount(lines);
  }
});

test('it says what is missing', async ({ page }) => {
  await open(page, config({}, { enabled: false }));
  await expect(tile(page).locator('.empty')).toHaveText('Turn on the Freebox in Settings › Connections › Internet provider');
  await open(page, config(), '/panel/', 'off');
  await expect(tile(page).locator('.empty')).toHaveText('Connect the Freebox in Settings › Connections › Internet provider');
});

test('nothing runs out of the smallest tile, also in a long language', async ({ page }) => {
  for (const show of ['overview', 'connection', 'devices', 'ports', 'wifi', 'system', 'history']) {
    await open(page, config({ show }, { language: 'de', size: { w: 2, h: 2 } }));
    await expect(tile(page).locator('.fb-body > :not(.empty)').first()).toBeVisible();
    const wide = await tile(page).evaluate((el) => { const r = el.getBoundingClientRect(); return [...el.querySelectorAll('.fb-body > *')].filter((x) => x.getBoundingClientRect().right > r.right + 1).map((x) => x.className); });
    expect(wide, show).toEqual([]);
  }
});

test('Settings asks the box, waits for it, and can forget it', async ({ page }) => {
  await open(page, config(), '/settings/#s/connections/isp', 'off');
  const card = page.locator('#ispCard');
  await expect(card.locator('#freeboxDisconnect')).toBeHidden();
  await card.locator('#freeboxConnect').click();
  await expect(card.locator('#freeboxState')).toHaveText('Accept the request on the Freebox itself');
  await expect(card.locator('#freeboxState')).toHaveText('Connected', { timeout: 6000 });
  await card.locator('#freeboxDisconnect').click();
  await expect(card.locator('#freeboxState')).toHaveText('');
  await expect(card.locator('#freeboxDisconnect')).toBeHidden();
});
