const { test, expect } = require('@playwright/test');

test('both previews follow the connected device, its rotation, and the fallback', async ({ page }) => {
  await page.goto('/settings/#pages');
  await expect(page.locator('#pageTabs .ptab').first()).toBeVisible();
  await page.evaluate(async () => {
    setStage('live');
    const toggle = [...document.querySelectorAll('#appearanceSettings button')].find(el =>
      el.textContent === window.PhoneBoxI18n.t('s.appearance.showPreview'));
    toggle.click();
    window.previewFixture = [
      { id: 'tablet', model: 'Tablet', lastSeen: Date.now(), viewport: { width: 1138, height: 711 } },
      { id: 'phone', model: 'Phone', lastSeen: Date.now(), viewport: { width: 800, height: 400 } },
    ];
    const fetchDemo = window.fetch;
    window.fetch = (input, init) => String(input).endsWith('/api/phones')
      ? Promise.resolve(Response.json(window.previewFixture)) : fetchDemo(input, init);
    await loadPhones(false);
  });
  const layout = page.locator('#previewBox iframe');
  const appearance = page.locator('#appearanceSettings iframe');
  for (const frame of [layout, appearance]) await expect(frame).toHaveCSS('width', '1138px');
  await page.locator('#stage .preview-device').selectOption('phone');
  for (const frame of [layout, appearance]) await expect(frame).toHaveCSS('width', '800px');
  await expect(page.locator('#appearanceSettings .preview-device')).toHaveValue('phone');

  await page.evaluate(async () => {
    window.previewFixture[1].viewport = { width: 400, height: 800 };
    await loadPhones(false);
  });
  for (const frame of [layout, appearance]) await expect(frame).toHaveCSS('height', '800px');

  await page.evaluate(async () => {
    window.previewFixture = [];
    await loadPhones(false);
  });
  for (const frame of [layout, appearance]) await expect(frame).toHaveCSS('width', '780px');
});

test('the previews keep the strip along the phone\'s camera, so cards are as wide as on the phone', async ({ page }) => {
  await page.goto('/settings/#pages');
  await expect(page.locator('#pageTabs .ptab').first()).toBeVisible();
  await page.evaluate(async () => {
    cfg.pages = [{ id: 'dev', title: 'Dev', enabled: true, widgets: [{ type: 'sessions', x: 7, y: 0, w: 5, h: 6 }] }];
    selPage = 0;
    window.previewFixture = [{ id: 'phone', model: 'Phone', lastSeen: Date.now(), viewport: { width: 914, height: 411 }, insets: { left: 0, top: 0, right: 48.76, bottom: 0 } }];
    const fetchDemo = window.fetch;
    window.fetch = (input, init) => String(input).endsWith('/api/phones')
      ? Promise.resolve(Response.json(window.previewFixture)) : fetchDemo(input, init);
    renderCanvas(); queuePreview();
    await loadPhones(false);
  });
  const panel = page.frameLocator('#previewBox iframe');
  const width = () => panel.locator('.w-sessions').first().evaluate((e) => e.offsetWidth);
  const columns = () => panel.locator('.w-sessions .s-list').first().evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
  await expect.poll(width).toBe(350); // 365 without the strip, which fits two columns
  await expect.poll(columns).toBe(1);

  // a computer's scroll bar would take room that a phone's does not
  await expect.poll(() => panel.locator('.w-sessions .s-list').first().evaluate((e) => getComputedStyle(e).scrollbarWidth)).toBe('none');

  // held upright, the strip is at the top: the sides are free
  await page.locator('#screenSeg [data-screen="upright"]').click();
  await expect.poll(() => panel.locator('html').evaluate((e) => [e.style.getPropertyValue('--safe-top'), e.style.getPropertyValue('--safe-right')])).toEqual(['48.76px', '0px']);
  await page.locator('#screenSeg [data-screen="phone"]').click();

  // a phone without a strip
  await page.evaluate(async () => { window.previewFixture[0].insets = null; await loadPhones(false); });
  await expect.poll(width).toBe(365);
  await expect.poll(columns).toBe(2);
});

test('the preview shows the phone\'s link, battery and font, and charts with a past', async ({ page }) => {
  await page.addInitScript(() => {
    window.__demoHistory = Array.from({ length: 80 }, (_, i) => ({ pc: { cpu: i, ramUsedGb: 8, ramTotalGb: 32, disks: [], seq: i + 1 }, ping: 12 }));
  });
  await page.route('**/api/preview/font?phone=phone', (r) => r.fulfill({ path: require('path').join(__dirname, '../../android/app/src/main/assets/www/fonts/VT323-Regular.ttf'), contentType: 'font/ttf' }));
  await page.goto('/settings/#pages');
  await expect(page.locator('#pageTabs .ptab').first()).toBeVisible();
  const panel = page.frameLocator('#previewBox iframe');
  await page.evaluate(async () => {
    cfg.pages = [{ id: 'pc', title: 'PC', enabled: true, widgets: [
      { type: 'clock', x: 0, y: 0, w: 6, h: 3, options: { status: true } }, { type: 'phone', x: 6, y: 0, w: 3, h: 3 }] }];
    selPage = 0;
    window.previewFixture = [{ id: 'phone', model: 'Phone', lastSeen: Date.now(), via: 'USB', viewport: { width: 914, height: 411 }, battery: { level: 63, plugged: true } }];
    const fetchDemo = window.fetch;
    window.fetch = (input, init) => String(input).endsWith('/api/phones')
      ? Promise.resolve(Response.json(window.previewFixture)) : fetchDemo(input, init);
    renderCanvas();
    await loadPhones(false);
  });
  const status = panel.locator('.w-clock .status');
  await expect(status).toContainText('USB');
  await expect(status).toContainText('63%');

  // a new report reaches the preview without an edit
  await page.evaluate(async () => { window.previewFixture[0].via = 'Wi-Fi'; window.previewFixture[0].battery = { level: 47, plugged: false }; await loadPhones(false); });
  await expect(status).toContainText('47%');
  await expect(status).not.toContainText('USB');
  await page.evaluate(async () => { window.previewFixture = []; await loadPhones(false); });
  await expect(status).not.toContainText('47%');

  // its charts start with the samples the agent kept, and its text has the phone's font with every weight
  const got = await panel.locator('html').evaluate(async () => {
    const main = await import('./main.js');
    return { cpu: main.hist.cpu.slice(0, 80), ping: main.hist.ping.slice(0, 80), fonts: [...document.fonts].map((f) => `${f.family} ${f.weight} ${f.status}`) };
  });
  expect(got.cpu).toEqual(Array.from({ length: 80 }, (_, i) => i));
  expect(new Set(got.ping)).toEqual(new Set([12]));
  expect(got.fonts).toContain('Roboto 100 900 loaded');
});
