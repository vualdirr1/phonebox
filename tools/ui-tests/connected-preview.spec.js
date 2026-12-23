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
