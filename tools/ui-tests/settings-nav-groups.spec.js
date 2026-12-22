// The Settings header and its menus: the theme and language pickers carry visible captions, the header keeps Save in
// reach and the unsaved state in words on a narrow window, and the menu says which part of the page is open.
const { test, expect } = require('@playwright/test');

// The OLED switch lives in its own card, which shows only when its setting is the one open.
async function openOled(page) {
  await page.goto('/settings/#s/device/display');
  const slug = await page.locator('[data-bind="display.pixelShift"]').evaluate((el) => el.closest('.card').dataset.slug);
  await page.goto('/settings/#s/device/' + slug);
  await expect(page.locator('[data-bind="display.pixelShift"]')).toBeVisible();
}

test.describe('header on a desktop window', () => {
  test('each picker has a visible caption and an accessible name', async ({ page }) => {
    await page.goto('/settings/#dashboard');
    await expect(page.getByRole('combobox', { name: 'Theme', exact: true })).toHaveId('themeSel');
    await expect(page.getByRole('combobox', { name: 'Language', exact: true })).toHaveId('langSel');
  });

  test('a change shows the unsaved state in words, and Save is enabled', async ({ page }) => {
    await openOled(page);
    await expect(page.locator('#hdr .dirty')).toBeHidden();
    await page.locator('[data-bind="display.pixelShift"]').check();
    await expect(page.locator('#hdr.is-dirty')).toHaveCount(1);
    await expect(page.locator('#hdr .dirty')).toContainText('Unsaved changes');
    await expect(page.locator('#hdr .dirty')).toBeVisible();
    await expect(page.locator('#save')).toBeEnabled();
  });
});

test.describe('header on a 390px phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the header wraps without a sideways scroll', async ({ page }) => {
    await page.goto('/settings/');
    const widths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    expect(widths.scroll).toBeLessThanOrEqual(widths.client);
  });

  test('Save stays reachable while the page scrolls', async ({ page }) => {
    await page.goto('/settings/#s/device/display');
    await expect(page.locator('#hdr')).toHaveCSS('position', 'sticky');
    await page.evaluate(() => window.scrollTo(0, 1500));
    const save = await page.locator('#save').boundingBox();
    const hdr = await page.locator('#hdr').boundingBox();
    expect(save.y).toBeGreaterThanOrEqual(0);
    expect(save.y + save.height).toBeLessThanOrEqual(hdr.y + hdr.height);
  });

  // the widest option of a picker, measured in its own font, plus room for the padding and the arrow
  const pickerFits = (page, id) => page.evaluate((selId) => {
    const el = document.getElementById(selId);
    const cs = getComputedStyle(el);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const widest = Math.max(0, ...[...el.options].map((o) => ctx.measureText(o.textContent).width));
    return { need: Math.ceil(widest + 36), have: Math.floor(el.getBoundingClientRect().width) };
  }, id);

  test('the theme and language pickers show their longest option in full', async ({ page }) => {
    await page.goto('/settings/#dashboard');
    for (const id of ['themeSel', 'langSel']) {
      const { need, have } = await pickerFits(page, id);
      expect(have, id).toBeGreaterThanOrEqual(need);
    }
  });

  for (const lang of ['de', 'ar']) {
    test(`the header holds the ${lang} interface at 390px without clipping or a sideways scroll`, async ({ page }) => {
      await page.goto('/settings/#dashboard');
      await page.locator('#langSel').selectOption(lang);
      await expect(page.locator('#langSel')).toHaveValue(lang);
      const widths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
      expect(widths.scroll).toBeLessThanOrEqual(widths.client);
      const { need, have } = await pickerFits(page, 'langSel');
      expect(have).toBeGreaterThanOrEqual(need);
      await page.evaluate(() => window.scrollTo(0, 1500));
      const save = await page.locator('#save').boundingBox();
      expect(save.y).toBeGreaterThanOrEqual(0);
    });
  }

  test('a change says Unsaved changes in words, not only with a dot', async ({ page }) => {
    await openOled(page);
    await page.locator('[data-bind="display.pixelShift"]').check();
    await expect(page.locator('#hdr .dirty')).toBeVisible();
    await expect(page.locator('#hdr .dirty span').last()).toBeVisible();
  });
});

test.describe('in-page jumps on a 390px phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  // a jump lands its target at the header's bottom edge, not under the header. Scroll offsets are whole pixels, so
  // the target can sit a pixel or so above the edge; a heading's text starts further down its line box than that.
  const belowHeader = async (page, selector) => {
    const hdr = await page.locator('#hdr').boundingBox();
    const target = await page.locator(selector).boundingBox();
    expect(target.y, selector).toBeGreaterThanOrEqual(hdr.y + hdr.height - 2);
  };

  test('Live preview from the setup guide leaves its controls under the header', async ({ page }) => {
    await page.goto('/settings/#guide');
    await page.locator('#guideLive').click();
    await expect(page.locator('#stageSeg')).toBeVisible();
    await page.waitForTimeout(400); // the smooth scroll the jump starts
    await belowHeader(page, '#stageSeg');
  });

  test('a navigation link to a section lands the section below the header', async ({ page }) => {
    await page.goto('/settings/#rules');
    // read down the page first: the jump is only visible when its target is above the window
    await page.evaluate(() => window.scrollTo(0, 1500));
    // a DOM click, so the link is not scrolled back into view before the jump
    await page.evaluate(() => document.querySelector('#autoTabs a[href="#shortcuts"]').click());
    await page.waitForTimeout(400);
    await expect(page.locator('#shortcuts')).toBeVisible();
    await belowHeader(page, '#shortcuts h2');
  });
});

test.describe('section links and new tabs', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  // a Ctrl, Shift or middle click asks the browser for a new tab or window: this tab must not change section
  for (const [name, opts] of [['Ctrl+click', { modifiers: ['Control'] }], ['Shift+click', { modifiers: ['Shift'] }], ['middle click', { button: 'middle' }]]) {
    test(`${name} on a section link leaves this tab on its section`, async ({ page }) => {
      await page.goto('/settings/#rules');
      const link = page.locator('#autoTabs a[href="#shortcuts"]');
      const [popup] = await Promise.all([
        page.context().waitForEvent('page', { timeout: 3000 }).catch(() => null),
        link.click(opts),
      ]);
      if (popup) await popup.close();
      await expect(page).toHaveURL(/#rules$/);
      await expect(page.locator('#rules')).toHaveClass(/\bon\b/);
      await expect(page.locator('#shortcuts')).not.toHaveClass(/\bon\b/);
    });
  }
});

test.describe('section links keep Back working', () => {
  test('Back returns to the section that was open', async ({ page }) => {
    await page.goto('/settings/#rules');
    await page.evaluate(() => document.querySelector('#autoTabs a[href="#shortcuts"]').click());
    await expect(page.locator('#shortcuts')).toHaveClass(/\bon\b/);
    await page.goBack();
    await expect(page).toHaveURL(/#rules$/);
    await expect(page.locator('#rules')).toHaveClass(/\bon\b/);
  });
});

test.describe('the menu', () => {
  const MENU = [
    ['Home', '#home', '#home'], ['Screen', '#pages', '#pages'], ['Services', '#services', '#services'], ['Automations', '#rules', '#rules'],
    ['Control Deck', '#s/system/control/perms', '#general'], ['Phone', '#s/system/phones', '#general'], ['Settings', '#dashboard', '#dashboard'],
  ];
  test('every entry opens its part and is the one marked', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/settings/');
    await expect(page.locator('#menuList a .nm')).toHaveText(MENU.map((m) => m[0]));
    for (const [name, href, section] of MENU) {
      await page.locator('#menuList a', { hasText: name }).click();
      expect(new URL(page.url()).hash, name).toBe(href);
      await expect(page.locator(section)).toHaveClass(/\bon\b/);
      await expect(page.locator('section.on')).toHaveCount(1);
      await expect(page.locator('#menuList a[aria-current="page"] .nm')).toHaveText(name);
      // only the parts with many settings of their own keep a list beside them
      await expect(page.locator('#nav')).toBeVisible({ visible: ['Control Deck', 'Phone', 'Settings'].includes(name) });
    }
  });

  test('a setting opened by its address marks the menu it belongs to', async ({ page }) => {
    for (const [hash, name] of [['#s/connections/mqtt', 'Services'], ['#s/ai/quotas', 'Services'], ['#s/device/night', 'Phone'], ['#shortcuts', 'Automations'], ['#webhooks', 'Automations'], ['#advanced', 'Settings'], ['#s/system/control/media', 'Control Deck']]) {
      await page.goto('/settings/' + hash);
      await expect(page.locator('#menuList a[aria-current="page"] .nm'), hash).toHaveText(name);
    }
  });

  test('Rules, Shortcuts and Webhooks are tabs of Automations', async ({ page }) => {
    await page.goto('/settings/#rules');
    await expect(page.locator('#autoTabs a')).toHaveText(['Rules', 'Shortcuts', 'Webhooks']);
    await page.locator('#autoTabs a', { hasText: 'Shortcuts' }).click();
    await expect(page.locator('#shortcuts')).toHaveClass(/\bon\b/);
    await expect(page.locator('#autoTabs a[aria-current="page"]')).toHaveText('Shortcuts');
    await page.goto('/settings/#pages');
    await expect(page.locator('#autoTabs')).toBeHidden();
  });
});
