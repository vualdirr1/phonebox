// The Settings dashboard: Home and Services say what needs attention, the search opens anything, the editor's tiles sit on
// the widgets the live panel draws, edits can be undone, and Control Deck and Rules show one thing at a time.
const { test, expect } = require('@playwright/test');

const loaded = (page) => page.waitForFunction(() => typeof cfg === 'object' && cfg);
async function open(page, hash = '', { width = 1366, height = 800 } = {}) {
  await page.setViewportSize({ width, height });
  await page.goto('/settings/' + hash);
  await loaded(page);
}

test('a service that reports an error is listed on Home, first in Services and counted in the menu', async ({ page }) => {
  await open(page, '#home');
  await expect(page.locator('#homeFixes')).toContainText('No problem reported');
  await expect(page.locator('#menuServicesN')).toBeHidden();
  await page.evaluate(() => {
    const note = noteService;
    note('octoprint', [{ name: 'Prusa MK3S', error: 'refused' }]);
    noteService = (slug, list) => { if (slug !== 'octoprint') note(slug, list); }; // the demo's own answer, still on its way, says all is well
    refreshIndexStatus();
  });
  await expect(page.locator('#menuServicesN')).toHaveText('1');
  const fix = page.locator('#homeFixes a[href="#s/connections/octoprint"]');
  await expect(fix).toBeVisible();
  await page.locator('#menuList a[data-menu="services"]').click();
  const first = page.locator('#services a.svc').first();
  await expect(first).toHaveAttribute('data-slug', 'octoprint');
  await first.click();
  await expect(page.locator('#general .card:visible')).toHaveCount(1);
  await expect(page.locator('#svcAlert')).toBeVisible();
  await expect(page.locator('#crumb')).toHaveText('Services › OctoPrint printers');
  await page.locator('#crumb a').click();
  await expect(page.locator('#services')).toHaveClass(/\bon\b/);
});

test('Services can be narrowed to one kind', async ({ page }) => {
  await open(page, '#services');
  const all = await page.locator('#services a.svc').count();
  await page.locator('#serviceFilter button', { hasText: 'AI agents' }).click();
  await expect(page.locator('#services a.svc[data-slug="mqtt"]')).toHaveCount(0);
  expect(await page.locator('#services a.svc').count()).toBeGreaterThan(2);
  await page.locator('#serviceFilter button').first().click();
  await expect(page.locator('#services a.svc')).toHaveCount(all);
});

test('the search opens a setting, a page and a widget from the keyboard', async ({ page }) => {
  await open(page, '#home');
  const search = page.locator('#globalSearch'), hits = page.locator('#globalSearchList [role="option"]');
  await search.fill('mqtt');
  await expect(hits.first()).toContainText('MQTT');
  await expect(search).toHaveAttribute('aria-expanded', 'true');
  await search.press('Enter');
  await expect(page).toHaveURL(/#s\/connections\/mqtt$/);
  await expect(page.locator('#globalSearchList')).toBeHidden();
  const title = await page.evaluate(() => cfg.pages[2].title);
  await search.fill(title);
  await hits.filter({ hasText: 'Pages' }).first().click();
  await expect(page.locator('#pages')).toHaveClass(/\bon\b/);
  await expect(page.locator('#peHead input[placeholder="Page name"]')).toHaveValue(title);
  await search.fill('zzzzqq');
  await expect(page.locator('#globalSearchList [role="status"]')).toBeVisible();
  await search.press('Escape');
  await expect(page.locator('#globalSearchList')).toBeHidden();
});

test('the tiles of the editor sit on the widgets the live panel draws', async ({ page }) => {
  await open(page, '#pages');
  const frame = page.frameLocator('#previewBox iframe');
  await expect(frame.locator('.page').first().locator('.w').first()).toBeVisible();
  await expect(page.locator('#canvas')).toHaveClass(/\bover\b/);
  const off = () => page.evaluate(() => {
    const f = document.querySelector('#previewBox iframe'), fr = f.getBoundingClientRect(), k = fr.width / f.offsetWidth;
    const p = curPage();
    return Math.max(...[...document.querySelectorAll('#canvas .wb')].map((tile, i) => {
      const w = f.contentDocument.querySelector(`.page [data-wid="${CSS.escape(p.widgets[i].id)}"]`);
      if (!w) return 0;
      const a = tile.getBoundingClientRect(), b = w.getBoundingClientRect();
      return Math.max(Math.abs(a.left - (fr.left + b.left * k)), Math.abs(a.top - (fr.top + b.top * k)), Math.abs(a.width - b.width * k));
    }));
  });
  await expect.poll(off).toBeLessThan(4);
  // and still do in a smaller window
  await page.setViewportSize({ width: 1000, height: 760 });
  await expect.poll(off).toBeLessThan(4);
});

test('Undo and Redo step through edits, in the buttons and on the keyboard, and Save keeps what is shown', async ({ page }) => {
  await open(page, '#pages');
  const undo = page.locator('#undo'), redo = page.locator('#redo'), count = () => page.evaluate(() => curPage().widgets.length);
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  await page.locator('#canvas .wb').first().click();
  const before = await count();
  await page.locator('#inspector button.danger').first().click();
  await expect.poll(count).toBe(before - 1);
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect.poll(count).toBe(before);
  await expect(page.locator('#canvas .wb')).toHaveCount(before);
  await expect(page.locator('#save')).toBeDisabled(); // back to what is saved
  await redo.click();
  await expect.poll(count).toBe(before - 1);
  await expect(page.locator('#save')).toBeEnabled();
  await page.locator('#menuList a[data-menu="screen"]').focus();
  await page.keyboard.press('Control+z');
  await expect.poll(count).toBe(before);
  await page.keyboard.press('Control+Shift+z');
  await expect.poll(count).toBe(before - 1);
});

test('in a text field Ctrl+Z stays the field\'s own', async ({ page }) => {
  await open(page, '#pages');
  await page.locator('#canvas .wb').first().click();
  const before = await page.evaluate(() => curPage().widgets.length);
  await page.locator('#inspector button.danger').first().click();
  await page.locator('#palSearch').fill('clock');
  await page.locator('#palSearch').press('Control+z');
  expect(await page.evaluate(() => curPage().widgets.length)).toBe(before - 1);
});

test('Control Deck shows the group its list names, and the whole card without one', async ({ page }) => {
  await open(page, '#s/system/control/media');
  const parts = page.locator('#controlSettings > *');
  const visible = () => parts.evaluateAll((els) => els.filter((e) => e.offsetParent && e.dataset.part && e.dataset.part !== 'all').map((e) => e.dataset.part));
  expect([...new Set(await visible())]).toEqual(['media']);
  await expect(page.locator('#nav a[aria-current="page"]')).toHaveAttribute('href', '#s/system/control/media');
  await expect(page.locator('#cdOutputs')).toBeHidden();
  await page.goto('/settings/#s/system/control/audio');
  await expect(page.locator('#cdOutputs')).toBeVisible(); // the outputs the audio widgets list
  await page.goto('/settings/#s/system/control');
  expect(new Set(await visible()).size).toBeGreaterThan(2);
  // every group of the list has something in it
  for (const id of await page.evaluate(() => DECK_PARTS.map(([id]) => id))) {
    await page.goto('/settings/#s/system/control/' + id);
    expect(await visible(), id).not.toHaveLength(0);
  }
});

test('a rule is a line until it is opened, and a new one starts open', async ({ page }) => {
  await open(page, '#rules');
  const rules = page.locator('#ruleList > .rule'), first = rules.first(), more = first.locator('.rule-more');
  expect(await rules.count()).toBeGreaterThan(1);
  await expect(first.locator('.rsentence')).toBeVisible();
  await expect(first.locator('.ropts')).toBeHidden();
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(first.locator('.ropts')).toBeVisible();
  const n = await rules.count();
  await page.locator('#ruleNew').click();
  await expect(rules).toHaveCount(n + 1);
  await expect(rules.last().locator('.ropts')).toBeVisible();
});

test('a service says which widgets use it, and a widget leads back to its service', async ({ page }) => {
  await open(page, '#s/connections/octoprint');
  await page.locator('#svcWidgets button, #svcWidgets a').first().click();
  await expect(page.locator('#pages')).toHaveClass(/\bon\b/);
  await page.evaluate(() => { cfg.pages[0].widgets = [{ id: 'o', type: 'octoprint', x: 0, y: 0, w: 4, h: 3, options: {} }]; selPage = 0; selWidget = 0; renderPages(); });
  await page.locator('#inspector a[href="#s/connections/octoprint"]').click();
  await expect(page.locator('#general .card[data-slug="octoprint"]')).toBeVisible();
});

test('the header keeps its height when an edit adds the unsaved words to it', async ({ page }) => {
  for (const width of [1280, 1366, 1440]) {
    await open(page, '#pages', { width });
    const height = () => page.evaluate(() => document.getElementById('hdr').offsetHeight);
    const before = await height();
    await page.evaluate(() => { curPage().title += ' 2'; changed(); });
    await expect(page.locator('#hdr .dirty')).toBeVisible();
    expect(await height(), `${width}px`).toBe(before);
  }
});

for (const [width, language] of [[390, 'en'], [780, 'de'], [820, 'fr'], [1000, 'de'], [1280, 'fr']]) {
  test(`no part of the page spills sideways at ${width}px in ${language}`, async ({ page }) => {
    test.slow(); // eight page loads
    await page.goto('/panel/style.css');
    await page.evaluate((language) => localStorage.setItem('pb-demo-config', JSON.stringify({ display: { language }, pages: [{ id: 'p', title: 'P', widgets: [{ id: 'c', type: 'clock', x: 0, y: 0, w: 4, h: 3 }] }] })), language);
    for (const hash of ['#home', '#pages', '#services', '#rules', '#s/system/control/perms', '#s/system/phones', '#dashboard', '#s/connections/mqtt']) {
      await open(page, hash, { width, height: 800 });
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), hash).toBeLessThanOrEqual(0);
    }
  });
}

test('loading the settings reads the sounds and Android\'s charge limit at once', async ({ page }) => {
  await open(page, '#home');
  const asked = await page.evaluate(async () => {
    const calls = [], sounds = refreshSoundRevs, charge = pollCharge;
    refreshSoundRevs = () => { calls.push('sounds'); return sounds(); };
    pollCharge = (menuOnly) => { if (menuOnly) calls.push('charge'); return charge(menuOnly); };
    try { await load(); } finally { refreshSoundRevs = sounds; pollCharge = charge; }
    return calls;
  });
  expect(asked.sort()).toEqual(['charge', 'sounds']);
});

test('Undo and Revert never share a name, and Undo brings back what Revert dropped', async ({ page }) => {
  await page.goto('/settings/#pages');
  await expect(page.locator('#palette .pal').first()).toBeVisible();
  const same = await page.evaluate(async () => {
    const select = document.getElementById('langSel'), out = [];
    for (const { value } of [...select.options].filter((o) => o.value)) {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 60));
      const undo = document.getElementById('undo').title.trim(), revert = document.getElementById('revert').textContent.trim();
      if (!revert || undo.toLowerCase() === revert.toLowerCase()) out.push(`${value}: ${revert}`);
    }
    return out;
  });
  expect(same).toEqual([]);

  await page.reload();
  await expect(page.locator('#palette .pal').first()).toBeVisible();
  const edited = await page.evaluate(() => { // the edit and Revert come faster than typing: still two steps
    cfg.pages[0].title = 'Kept';
    changed();
    document.getElementById('revert').click();
    return true;
  });
  expect(edited).toBe(true);
  await expect(page.locator('#revert')).toBeDisabled();
  expect(await page.evaluate(() => cfg.pages[0].title)).not.toBe('Kept');
  await page.locator('#undo').click();
  await expect.poll(() => page.evaluate(() => cfg.pages[0].title)).toBe('Kept');
  await expect(page.locator('#save')).toBeEnabled();
});
