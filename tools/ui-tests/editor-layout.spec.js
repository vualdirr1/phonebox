// The screen editor's layout: the preview with the strip of pages under it, and beside it one panel that holds the widget
// list, the options of the selected widget or the page's settings, whichever is being used.
const { test, expect } = require('@playwright/test');

const clock = (i, x, y) => ({ id: 'w' + i, type: 'clock', x, y, w: 3, h: 2, options: {} });
const pages = (n, widgets = []) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, title: 'Page ' + (i + 1), icon: '📄', widgets: i === 0 ? widgets : [] }));

async function open(page, { n = 3, widgets = [clock(0, 0, 0)], width = 1366, height = 768, language = 'en' } = {}) {
  await page.setViewportSize({ width, height });
  await page.goto('/panel/style.css');
  await page.evaluate(({ pages, language }) => {
    localStorage.clear();
    localStorage.setItem('pb-editor-screen', 'phone');
    localStorage.setItem('pb-demo-config', JSON.stringify({ display: { language, theme: 'default', idleReturnSec: 0 }, pages }));
  }, { pages: pages(n, widgets), language });
  await page.goto('/settings/#pages');
  await expect(page.locator('#canvas .wb').first()).toBeVisible();
  await expect(page.locator('#palette .pal, #palette .pal-cat').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
}

const box = (page, selector) => page.evaluate((selector) => {
  const r = document.querySelector(selector).getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
}, selector);

test('at 1366 x 768 the canvas and the widget search are both on the first screen', async ({ page }) => {
  await open(page);
  const canvas = await box(page, '#canvas'), search = await box(page, '#palSearch'), head = await box(page, '#peHead');
  expect(canvas.bottom).toBeLessThanOrEqual(768);
  expect(search.bottom).toBeLessThanOrEqual(768);
  // the head is one row, not the 250 px card with 40 controls it was
  expect(head.height).toBeLessThan(100);
});

test('the widget list is beside the preview, a selected widget takes its place, and closing it brings the list back', async ({ page }) => {
  await open(page);
  const canvas = await box(page, '#canvas'), list = await box(page, '#palCard'), tabs = await box(page, '#pageTabs'), bar = await box(page, '.stage-bar');
  expect(list.left).toBeGreaterThanOrEqual(canvas.right);
  expect(list.top).toBeLessThan(canvas.bottom);
  expect(tabs.top).toBeGreaterThanOrEqual(canvas.bottom);
  expect(bar.bottom).toBeLessThanOrEqual(canvas.top);
  await expect(page.locator('#stageSeg button')).toHaveCount(2);
  await expect(page.locator('#screenSeg button')).toHaveCount(4);
  await expect(page.locator('#inspector')).toBeHidden();
  await page.locator('#canvas .wb').first().click();
  await expect(page.locator('#inspector')).toContainText('Clock');
  await expect(page.locator('#palCard')).toBeHidden();
  expect((await box(page, '#inspector')).left).toBeGreaterThanOrEqual(canvas.right);
  await page.locator('#inspectorClose').click();
  await expect(page.locator('#palCard')).toBeVisible();
  await expect(page.locator('#inspector')).toBeHidden();
  await expect(page.locator('#canvas .wb.sel')).toHaveCount(0);
  // the page's settings use the same place
  await page.locator('#pageSettingsBtn').click();
  await expect(page.locator('#pageSettings')).toBeVisible();
  await expect(page.locator('#palCard')).toBeHidden();
  expect((await box(page, '#pageSettings')).left).toBeGreaterThanOrEqual(canvas.right);
});

test('the page head keeps the icon, the name, Shown and the home page in view, and folds the rest into Page settings', async ({ page }) => {
  await open(page);
  const head = page.locator('#peHead');
  await expect(head.locator('input.icon-input')).toBeVisible();
  await expect(head.locator('input[placeholder="Page name"]')).toHaveValue('Page 1');
  await expect(head.getByText('Shown', { exact: true })).toBeVisible();
  await expect(head.getByRole('button', { name: 'Home page' })).toBeVisible();
  const toggle = page.locator('#pageSettingsBtn');
  await expect(toggle).toHaveText('Page settings');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toHaveAttribute('aria-controls', 'pageSettings');
  // folded: no photo background, appearance, back-home time or housekeeping button on screen
  await expect(page.locator('#pageSettings')).toBeHidden();
  for (const name of ['Replace with template…', 'Duplicate page', 'Export page', 'Clear', 'Delete page']) await expect(head.getByRole('button', { name })).toBeHidden();
  await expect(head.getByLabel('Photo background')).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#pageSettings')).toBeVisible();
  for (const name of ['Replace with template…', 'Duplicate page', 'Export page', 'Clear', 'Delete page']) await expect(head.getByRole('button', { name })).toBeVisible();
  await expect(head.getByLabel('Photo background')).toBeAttached();
  await expect(head.getByText('Back home after')).toBeVisible();
  await expect(head.locator('details[aria-label="Page appearance"]')).toBeVisible();
  await toggle.click();
  await expect(page.locator('#pageSettings')).toBeHidden();
});

test('Page settings stays open while the head is drawn again and when another page is picked', async ({ page }) => {
  await open(page);
  await page.locator('#pageSettingsBtn').click();
  // the photo background switch draws the head again
  await page.locator('#peHead label.check', { hasText: 'Photo background' }).click();
  await expect(page.locator('#peHead select[aria-label="Picture"]')).toBeVisible();
  await expect(page.locator('#pageSettingsBtn')).toHaveAttribute('aria-expanded', 'true');
  // so does the home page button (the first page is the home page already, so pick the second)
  await page.locator('#pageTabs .ptab').nth(1).click();
  await expect(page.locator('#peHead input[placeholder="Page name"]')).toHaveValue('Page 2');
  await expect(page.locator('#pageSettings')).toBeVisible();
  await page.locator('#peHead').getByRole('button', { name: 'Make home' }).click();
  await expect(page.locator('#peHead').getByRole('button', { name: 'Home page' })).toBeVisible();
  await expect(page.locator('#pageSettings')).toBeVisible();
  // and the folded controls still work
  await page.locator('#peHead').getByRole('button', { name: 'Duplicate page' }).click();
  await expect(page.locator('#pageTabs .ptab')).toHaveCount(4);
  await expect(page.locator('#peHead input[placeholder="Page name"]')).toHaveValue(/^Page 2/);
  await expect(page.locator('#pageSettings')).toBeVisible();
});

test('the title and Shown in the compact row still edit the page', async ({ page }) => {
  await open(page);
  await page.locator('#peHead input[placeholder="Page name"]').fill('Desk');
  await expect(page.locator('#pageTabs .ptab').first().locator('.pt-name')).toHaveText('Desk');
  await page.locator('#peHead label.check', { hasText: 'Shown' }).click();
  await expect(page.locator('#pageTabs .ptab').first()).toHaveClass(/\boff\b/);
  expect(await page.evaluate(() => [cfg.pages[0].title, cfg.pages[0].enabled])).toEqual(['Desk', false]);
});

test('thirty-three pages wrap under the preview, picking one keeps the window still, and dragging reorders', async ({ page }) => {
  await open(page, { n: 33 });
  await expect(page.locator('#pageTabs .ptab')).toHaveCount(33);
  await expect(page.locator('#pageTabs button', { hasText: 'New page' })).toBeAttached();
  await page.locator('#pageTabs .ptab').nth(28).scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  await page.locator('#pageTabs .ptab').nth(28).click();
  await expect(page.locator('#peHead input[placeholder="Page name"]')).toHaveValue('Page 29');
  expect(await page.evaluate(() => scrollY)).toBe(y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // dragging a tab onto another still reorders
  await page.locator('#pageTabs .ptab').nth(1).dragTo(page.locator('#pageTabs .ptab').nth(3));
  expect(await page.evaluate(() => cfg.pages.slice(0, 4).map((p) => p.title))).toEqual(['Page 1', 'Page 3', 'Page 4', 'Page 2']);
});

test('the side panel stays below the header and scrolls inside its own box', async ({ page }) => {
  await open(page, { n: 33, widgets: [{ id: 'pet', type: 'pet', x: 0, y: 0, w: 4, h: 3, options: {} }] });
  for (const id of ['#palCard', '#inspector']) {
    if (id === '#inspector') { await page.evaluate(() => scrollTo(0, 0)); await page.locator('#canvas .wb').first().click(); }
    await page.evaluate(() => window.scrollTo(0, 300));
    const panel = await box(page, id), header = await box(page, '#hdr');
    expect(panel.top, id).toBeGreaterThanOrEqual(header.bottom);
    expect(panel.bottom, id).toBeLessThanOrEqual(768);
    expect(await page.locator(id).evaluate((e) => [e, ...e.querySelectorAll('*')].some((x) => x.scrollHeight > x.clientHeight + 100 && ['auto', 'scroll'].includes(getComputedStyle(x).overflowY))), id).toBe(true);
  }
});

test('the list, a drop on the canvas and the inspector work together', async ({ page }) => {
  await open(page, { height: 1500 });
  await page.locator('#palSearch').fill('note');
  await page.locator('#palette .pal[data-type="note"]').click();
  expect(await page.evaluate(() => cfg.pages[0].widgets.map((w) => w.type))).toEqual(['clock', 'note']);
  // the list stays while widgets are being added from it, and a drop onto a free cell of the canvas places another
  const at = await page.evaluate(() => {
    const canvas = document.getElementById('canvas'), r = canvas.getBoundingClientRect(), c = canvas.children[4 * 12 + 8].getBoundingClientRect();
    return { x: c.left + c.width / 2 - r.left, y: c.top + c.height / 2 - r.top };
  });
  await page.locator('#palSearch').fill('forecast');
  await page.locator('#palette .pal[data-type="forecast"]').dragTo(page.locator('#canvas'), { targetPosition: at });
  expect(await page.evaluate(() => cfg.pages[0].widgets.length)).toBe(3);
  // a click on a tile opens its options
  await page.locator('#canvas .wb').first().click();
  await expect(page.locator('#canvas .wb.sel')).toHaveCount(1);
  await expect(page.locator('#inspector')).toContainText('Clock');
});

test('in a narrow window the editor is one column in the order canvas, inspector, list, with no sideways scroll', async ({ page }) => {
  await open(page, { n: 12, width: 800, height: 900 });
  const [canvas, inspector, list, head] = [await box(page, '#canvas'), await box(page, '#inspector'), await box(page, '#palCard'), await box(page, '#peHead')];
  expect(inspector.top).toBeGreaterThanOrEqual(canvas.bottom);
  expect(list.top).toBeGreaterThanOrEqual(inspector.bottom);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(head.right).toBeLessThanOrEqual(800);
  // the list is not sticky in one column, and the tab box is limited so the editor is not pushed down by the tabs
  expect(await page.locator('#palCard').evaluate((e) => getComputedStyle(e).position)).toBe('static');
  expect(await page.locator('#pageTabs .ptab-list').evaluate((e) => e.clientHeight)).toBeLessThanOrEqual(0.4 * 900 + 1);
  // the compact row wraps instead of overflowing, and Page settings still opens
  await page.locator('#pageSettingsBtn').click();
  await expect(page.locator('#peHead').getByRole('button', { name: 'Clear' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the new strings are translated and the page tabs box has a name', async ({ page }) => {
  await open(page, { language: 'tr' });
  await expect(page.locator('#pageSettingsBtn')).toHaveText('Sayfa ayarları');
  await expect(page.locator('#pageTabs .ptab-list')).toHaveAttribute('aria-label', /\S/);
  await open(page, { language: 'ar' });
  await expect(page.locator('#pageSettingsBtn')).toHaveText('إعدادات الصفحة');
  await expect(page.locator('#pageSettingsBtn')).toHaveAttribute('title', /\S/);
});

test('the side panel grows with the window and keeps the phone in view', async ({ page }) => {
  const at = async (width) => {
    await page.setViewportSize({ width, height: 900 });
    return page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      const pal = box('#palCard'), stage = box('#stage'), hint = box('#peRest > .layout-hint'), chips = document.querySelector('#palChips');
      return { pal: Math.round(pal.width), gap: Math.round(pal.left - stage.right), stage: Math.round(stage.width), hint: Math.round(hint.left - stage.left),
        chipsCut: chips.scrollHeight - chips.clientHeight, over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
  };
  await page.goto('/settings/#pages');
  await expect(page.locator('#palette .pal').first()).toBeVisible();
  const narrow = await at(1280), wide = await at(1920);
  expect(narrow.pal).toBe(360);
  expect(narrow.stage).toBeGreaterThan(600);
  expect(wide.pal).toBeGreaterThan(520);
  expect(wide.stage).toBe(900); // the phone gives nothing up for it
  for (const w of [narrow, wide]) {
    expect(w.gap).toBeGreaterThanOrEqual(20);
    expect(w.hint).toBe(0);
    expect(w.chipsCut).toBeLessThanOrEqual(1);
    expect(w.over).toBeLessThanOrEqual(0); // negative: the room kept for the scroll bar
  }
});
