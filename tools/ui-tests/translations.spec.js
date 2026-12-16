// Settings › System › Translations: the user's corrections of the interface text. An override must keep exactly the
// placeholders and tags of its English text; one that does not is refused by the editor and, if it reaches config.json
// anyway, ignored by the settings page and the panel, which show the shipped text instead (no markup is ever written).
const { test, expect } = require('@playwright/test');

const XSS = '<img src=x onerror="window.__pwned=1">';

async function seed(page, extra) {
  await page.goto('/settings/');
  await page.evaluate(async (extra) => {
    const r = await fetch('/api/settings');
    const cfg = await r.json();
    Object.assign(cfg, extra);
    await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Config-Version': r.headers.get('X-Config-Version') }, body: JSON.stringify(cfg) });
  }, extra);
  await page.goto('about:blank'); // the next visit loads the settings again, even one that only adds a #hash
}

test('saved overrides change the settings page and the panel, and broken ones show the shipped text', async ({ page }) => {
  await seed(page, {
    display: { language: 'fr' },
    translations: { fr: {
      's.save': { text: 'Sauvegarder maintenant', source: 'Save', shipped: 'Enregistrer' },
      'panel.endAll': { text: 'Tout arrêter', source: 'End all' },
      // a hand-edited config.json: markup the English text does not have, with an English "source" made to match it
      's.cal.hint': { text: XSS, source: XSS },
      'panel.answerSend': { text: 'Envoyer ' + XSS, source: 'Send' },
      'tc:Clock': { text: XSS },
    } },
  });
  await page.goto('/settings/');
  await expect(page.locator('#save')).toHaveText('Sauvegarder maintenant');
  const settings = await page.evaluate(() => ({
    hint: document.querySelector('[data-i18n-html="s.cal.hint"]').innerHTML,
    shippedHint: window.PhoneBoxI18n.STRINGS.fr['s.cal.hint'],
    clock: window.PhoneBoxI18n.tc('Clock'),
    imgs: document.querySelectorAll('img[src="x"]').length,
    pwned: window.__pwned,
  }));
  expect(settings.hint).toBe(settings.shippedHint); // the shipped French text, with its own tags
  expect(settings.hint).toContain('<b>');
  expect(settings.clock).toBe('Horloge');
  expect(settings.imgs).toBe(0);
  expect(settings.pwned).toBeUndefined();

  await page.goto('/panel/');
  await expect(page.locator('#psAll')).toHaveText('Tout arrêter');
  const panel = await page.evaluate(() => ({
    send: document.getElementById('apCustomSend').textContent,
    imgs: document.querySelectorAll('img[src="x"]').length,
    pwned: window.__pwned,
  }));
  expect(panel.send).toBe('Envoyer');
  expect(panel.send).not.toContain('img');
  expect(panel.imgs).toBe(0);
  expect(panel.pwned).toBeUndefined();
});

async function openEditor(page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/settings/#s/system/translations');
  await expect(page.locator('#trLang')).toBeVisible();
  await page.locator('#trLang').selectOption('fr');
}
const row = (page, key) => page.locator(`.tr-row[data-key="${key}"]`);

test('the editor refuses to save an override whose tags differ from the English text', async ({ page }) => {
  await openEditor(page);
  await page.locator('#trSearch').fill('s.save');
  const field = row(page, 's.save').locator('textarea');
  await field.fill('Enregistrer <b>tout</b>');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(row(page, 's.save').locator('.tr-err')).toContainText('<b>');
  await page.locator('#save').click();
  await expect(page.locator('#toast')).toContainText('(1)');
  await expect(page.locator('.pal-chip[data-filter="invalid"]')).toHaveAttribute('aria-pressed', 'true');
  let saved = await page.evaluate(async () => (await (await fetch('/api/settings')).json()).translations);
  expect(saved?.fr?.['s.save']).toBeUndefined();

  await page.locator('#trSearch').fill('s.save');
  await row(page, 's.save').locator('textarea').fill('Enregistrer tout');
  await expect(row(page, 's.save')).toContainText('Not saved');
  await page.locator('#save').click();
  await expect(page.locator('#save')).toBeDisabled();
  saved = await page.evaluate(async () => (await (await fetch('/api/settings')).json()).translations);
  expect(saved.fr['s.save']).toEqual({ text: 'Enregistrer tout', source: 'Save', shipped: 'Enregistrer' });
});

test('a placeholder is kept, and an English change since the override asks for a review', async ({ page }) => {
  await seed(page, { translations: { fr: { 'panel.moreWaiting': { text: '{n} autres en attente', source: '{n} waiting' } } } });
  await openEditor(page);
  await page.locator('.pal-chip[data-filter="review"]').click();
  const r = row(page, 'panel.moreWaiting');
  await expect(r).toContainText('English changed');
  await r.locator('textarea').fill('autres en attente');
  await expect(r.locator('.tr-err')).toContainText('{n}');
  await r.locator('textarea').fill('{n} encore en attente');
  await expect(r).toContainText('Your override'); // edited against the current English: reviewed, and still in view
  await page.locator('#save').click();
  await expect(page.locator('#toast')).not.toContainText('(1)');
  const saved = await page.evaluate(async () => (await (await fetch('/api/settings')).json()).translations.fr['panel.moreWaiting']);
  expect(saved.text).toBe('{n} encore en attente');
  expect(saved.source).toBe('{n} more waiting');
});

test('an import shows what it would change before applying, and reset all asks first', async ({ page }) => {
  await seed(page, { translations: { fr: { 's.revert': { text: 'Annuler les modifications', source: 'Revert' } } } });
  await openEditor(page);
  await page.locator('#trApp input[type=file]').setInputFiles({
    name: 'translations.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ fr: {
      's.revert': 'Annuler les changements', 's.save': 'Valider', 'no.such.key': 'Texte', 's.cal.hint': XSS,
    } })),
  });
  const box = page.locator('.tr-imp');
  await expect(box.locator('.tr-imp-row.new')).toContainText('s.save');
  await expect(box.locator('.tr-imp-row.conflict')).toContainText('s.revert');
  await expect(box.locator('.tr-imp-row.unknown')).toContainText('no.such.key');
  await expect(box.locator('.tr-imp-row.invalid')).toContainText('s.cal.hint');
  await expect(page.locator('#trImportApply')).toHaveText('Apply 1');
  await page.locator('#trImpRep').check();
  await page.locator('#trImportApply').click();
  expect(await page.evaluate(() => cfg.translations.fr)).toMatchObject({
    's.revert': { text: 'Annuler les changements' }, 's.save': { text: 'Valider' },
  });
  expect(await page.evaluate(() => Object.keys(cfg.translations.fr).sort())).toEqual(['s.revert', 's.save']);

  await page.locator('#trResetAll').click();
  await expect(page.locator('.tr-confirm')).toContainText('2');
  await page.locator('#trResetConfirm').click();
  expect(await page.evaluate(() => cfg.translations.fr)).toBeUndefined();
  await page.locator('#revert').click();
  expect(await page.evaluate(() => Object.keys(cfg.translations.fr))).toEqual(['s.revert']);
});
