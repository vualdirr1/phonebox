// Settings › Pages, Live preview: Edit lays the layout grid over the real panel, so widgets are selected, moved and resized
// on it; Try leaves the panel to be touched. Also the page's use of a wide window.
const { test, expect } = require('@playwright/test');

const clock = { id: 'c', type: 'clock', x: 0, y: 0, w: 3, h: 2, options: {} };
const note = { id: 'n', type: 'note', x: 6, y: 2, w: 3, h: 2, options: { text: 'Hello' } };

async function open(page, { width = 1366, height = 900, screen = 'phone', pages, display = {}, live = true } = {}) {
  await page.setViewportSize({ width, height });
  await page.goto('/panel/style.css');
  await page.evaluate(({ pages, screen, display }) => {
    localStorage.clear();
    localStorage.setItem('pb-editor-screen', screen);
    localStorage.setItem('pb-demo-config', JSON.stringify({ display: { language: 'en', theme: 'default', idleReturnSec: 0, ...display }, pages }));
  }, { screen, display, pages: pages || [{ id: 'one', title: 'One', widgets: [clock, note] }, { id: 'two', title: 'Two', widgets: [{ ...note, id: 'n2' }] }] });
  await page.goto('/settings/#pages');
  await expect(page.locator('#canvas .wb').first()).toBeVisible();
  if (live) {
    await page.locator('#stageSeg [data-v="live"]').click();
    await expect(page.locator('#canvas')).toHaveClass(/\bover\b/);
  }
}
const widget = (page, id) => page.frameLocator('#previewBox iframe').locator(`[data-wid="${id}"]`);
const tile = (page, i) => page.locator(`#canvas .wb[data-i="${i}"]`);
const at = (page, i) => page.evaluate((i) => { const { x, y, w, h } = cfg.pages[0].widgets[i]; return { x, y, w, h }; }, i);

/** The tile of the grid and the widget it stands for cover the same place on screen. */
async function expectAligned(page, i, id) {
  await expect(async () => {
    const a = await tile(page, i).boundingBox(), b = await widget(page, id).boundingBox();
    for (const k of ['x', 'y', 'width', 'height']) expect(Math.abs(a[k] - b[k]), k).toBeLessThan(2.5);
  }).toPass({ timeout: 5000 });
}

async function drag(page, from, dx, dy) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 4 });
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 4 });
  await page.mouse.up();
}

for (const [name, options] of [
  ['a phone', {}],
  ['a tablet with more rows', { screen: 'tablet', height: 1200, display: { tabletRows: true } }],
  ['an upright phone', { screen: 'upright' }],
  ['a right-to-left language', { display: { language: 'ar' } }],
]) {
  test(`the grid lies on the panel's widgets: ${name}`, async ({ page }) => {
    await open(page, options);
    await expectAligned(page, 0, 'c');
    await expectAligned(page, 1, 'n');
  });
}

test('a click selects the widget, a drag moves it and its corner resizes it, on the live panel', async ({ page }) => {
  await open(page);
  await expectAligned(page, 1, 'n');
  await tile(page, 1).click();
  await expect(page.locator('#inspector')).toContainText('A sticky note');
  const grid = await page.locator('#canvas').boundingBox(), cw = grid.width / 12, ch = grid.height / 6;

  let b = await tile(page, 1).boundingBox();
  await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, -cw * 2, ch);
  expect(await at(page, 1)).toEqual({ x: 4, y: 3, w: 3, h: 2 });
  await expectAligned(page, 1, 'n'); // the panel followed

  b = await tile(page, 1).boundingBox();
  await drag(page, { x: b.x + b.width - 5, y: b.y + b.height - 5 }, cw * 2, ch);
  expect(await at(page, 1)).toEqual({ x: 4, y: 3, w: 5, h: 3 });
  await expectAligned(page, 1, 'n');
  await expect(page.locator('#save')).toBeEnabled();
});

test('Try hands the panel back, and Edit returns to the page being edited', async ({ page }) => {
  await open(page);
  await page.locator('#liveSeg [data-live="try"]').click();
  await expect(page.locator('#canvas')).toBeHidden();
  const panel = page.frameLocator('#previewBox iframe');
  await panel.locator('#pager').evaluate((e) => e.scrollTo({ left: e.clientWidth, behavior: 'instant' })); // a swipe
  await expect(widget(page, 'n2')).toBeInViewport();
  await page.locator('#liveSeg [data-live="edit"]').click();
  await expect(page.locator('#canvas')).toHaveClass(/\bover\b/);
  await expectAligned(page, 0, 'c');
  // the choice is kept, and Layout has neither the buttons nor the grid's live position
  await page.locator('#liveSeg [data-live="try"]').click();
  await page.reload();
  await expect(page.locator('#liveSeg [data-live="try"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#stageSeg [data-v="layout"]').click();
  await expect(page.locator('#liveSeg')).toBeHidden();
  await expect(page.locator('#canvas')).toBeVisible();
  await expect(page.locator('#canvas')).not.toHaveClass(/\bover\b/);
  expect(await page.locator('#canvas').evaluate((e) => [e.style.width, e.style.left, e.style.rowGap])).toEqual(['', '', '']);
});

test('a page the panel does not show keeps opaque tiles, not a grid over another page', async ({ page }) => {
  await open(page);
  await page.locator('#peHead label.check', { hasText: 'Shown' }).click();
  await expect(page.locator('#canvas')).not.toHaveClass(/\bover\b/);
  await expect(tile(page, 0).locator('.wb-in')).toBeVisible();
  await page.locator('#peHead label.check', { hasText: 'Shown' }).click();
  await expect(page.locator('#canvas')).toHaveClass(/\bover\b/);
});

test('a widget from the list can be dropped on the live panel', async ({ page }) => {
  await open(page, { height: 1500 });
  const spot = await page.evaluate(() => {
    const canvas = document.getElementById('canvas'), r = canvas.getBoundingClientRect(), c = canvas.children[4 * 12 + 1].getBoundingClientRect();
    return { x: c.left + c.width / 2 - r.left, y: c.top + c.height / 2 - r.top };
  });
  await page.locator('#palSearch').fill('sticky note');
  await page.locator('#palette .pal[data-type="note"]').dragTo(page.locator('#canvas'), { targetPosition: spot });
  expect(await page.evaluate(() => cfg.pages[0].widgets.length)).toBe(3);
});

test('a 1920 px window: the index at the edge, the options beside the page and the list under it', async ({ page }) => {
  await open(page, { width: 1920, height: 1080, pages: [{ id: 'one', title: 'One', widgets: [{ id: 'p', type: 'pet', x: 0, y: 0, w: 4, h: 3, options: {} }] }] });
  await tile(page, 0).click();
  await expect(page.locator('#inspector')).toContainText('Pet');
  const box = (s) => page.locator(s).boundingBox();
  const [nav, phone, inspector, list, head] = [await box('#nav'), await box('#stage .phone'), await box('#inspector'), await box('#palCard'), await box('#peHead')];
  expect(nav.x).toBeLessThan(40);
  expect(phone.width).toBeGreaterThan(900);
  expect(inspector.x).toBeGreaterThanOrEqual(phone.x + phone.width);
  expect(inspector.y).toBeLessThan(phone.y);
  expect(inspector.y + inspector.height).toBeLessThanOrEqual(1080);
  expect(list.y).toBeGreaterThanOrEqual(phone.y + phone.height);
  expect(list.y).toBeLessThan(phone.y + phone.height + 60); // a long inspector does not push it down
  expect((await box('#stage')).y - (head.y + head.height)).toBeLessThan(30);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // the other sections keep a readable width
  await page.goto('/settings/#rules');
  await expect(page.locator('section#rules')).toBeVisible();
  expect((await box('section#rules')).width).toBeLessThanOrEqual(1040);
});

for (const width of [1000, 1366, 1920, 2560]) {
  test(`the entries of the widget list do not overlap in a ${width} px window`, async ({ page }) => {
    await open(page, { width, height: 1080, live: false });
    await expect(page.locator('#palette .pal').first()).toBeVisible();
    const m = await page.evaluate(() => {
      const items = [...document.querySelectorAll('#palette .pal')].map((e) => ({ r: e.getBoundingClientRect(), cut: e.scrollHeight - e.clientHeight }));
      let overlaps = 0;
      items.forEach((a, i) => items.slice(i + 1).forEach((b) => {
        if (a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) overlaps++;
      }));
      return { count: items.length, overlaps, cut: items.filter((x) => x.cut > 2).length };
    });
    expect(m.count).toBeGreaterThan(20);
    expect(m).toMatchObject({ overlaps: 0, cut: 0 });
  });
}
