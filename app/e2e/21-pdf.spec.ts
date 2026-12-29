import { readFileSync } from 'node:fs';
import { DESK, expect, PHONE, t, test, type App, type Page } from './app';
import { pdf } from './pdf';

const form = async (app: App) => { await app.own(); await app.page.goto('/#/t/own/materials'); await app.page.getByRole('button', { name: t.mats.add, exact: true }).click(); return app.dialog(t.mats.formTitle); };
/** Чи є на показаній сторінці чорнило і скільки: порожній аркуш означав би, що шрифт не завантажився. */
const ink = (page: Page) => page.locator('.pic img').evaluate(async (e: HTMLImageElement) => {
  await e.decode();
  const c = document.createElement('canvas'); c.width = 200; c.height = 283;
  const g = c.getContext('2d')!; g.drawImage(e, 0, 0, 200, 283);
  return g.getImageData(0, 0, 200, 283).data.filter((v, i) => i % 4 === 0 && v < 128).length;
});

for (const [where, viewport] of [['1300 px', DESK], ['390 px', PHONE]] as const) test.describe(`PDF, ${where}`, () => {
  test.use({ viewport });
  test(`додати PDF на три сторінки, погортати й завантажити той самий файл (${where})`, async ({ app, page }) => {
    const d = await form(app), file = pdf(['I', 'MMMMMMMM', 'II']);
    await d.locator('input[type=file]').setInputFiles(file);
    await expect(d.getByText('PDF, 3 сторінки', { exact: true })).toBeVisible();
    await expect(d.locator('select').first(), 'PDF — радше папір, ніж фото').toHaveValue('other');
    await d.getByLabel(t.mats.name, { exact: true }).fill('Свідоцтво: копія');
    await d.getByRole('button', { name: t.form.save, exact: true }).click();
    await expect(d).toBeHidden();
    const tile = page.locator('.tile');
    await expect(tile).toContainText('PDF');
    await expect(tile.locator('img')).toBeVisible();
    // Після оновлення сторінки документ лишається
    await page.reload();
    await page.locator('.tile').click();
    const look = app.dialog('Свідоцтво: копія'), next = look.getByRole('button', { name: t.mats.next, exact: true }), prev = look.getByRole('button', { name: t.mats.prev, exact: true });
    await expect(look.getByText('1 з 3', { exact: true })).toBeVisible();
    await expect(prev).toHaveAttribute('aria-disabled', 'true');
    const one = await ink(page);
    expect(one, 'літеру намальовано').toBeGreaterThan(5);
    await next.click();
    await expect(look.getByText('2 з 3', { exact: true })).toBeVisible();
    await expect(page.locator('.pic img')).toBeVisible();
    expect(await ink(page), 'друга сторінка — інша').toBeGreaterThan(one * 3);
    await next.click();
    await expect(next).toHaveAttribute('aria-disabled', 'true');
    for (const b of [next, prev, look.getByRole('button', { name: t.mats.zoomIn, exact: true })]) { const r = (await b.boundingBox())!; expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(43.9); }
    const [got] = await Promise.all([page.waitForEvent('download'), look.getByRole('button', { name: t.mats.savePdf, exact: true }).click()]);
    expect(got.suggestedFilename()).toBe('Свідоцтво копія.pdf');
    expect(readFileSync(await got.path()).equals(file.buffer), 'байт у байт').toBe(true);
  });
});

test('непридатний і завеликий PDF: зрозуміле пояснення, форма лишається', async ({ app }) => {
  const d = await form(app), input = d.locator('input[type=file]');
  await input.setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('це не PDF') });
  await expect(d.getByText(t.mats.bad, { exact: true })).toBeVisible();
  await expect(d.getByRole('button', { name: t.form.save, exact: true })).toBeDisabled();
  await input.setInputFiles(pdf(['I'], 30_000_001));
  await expect(d.getByText(t.mats.big, { exact: true })).toBeVisible();
  await input.setInputFiles(pdf(['I']));
  await expect(d.getByText('PDF, 1 сторінка', { exact: true })).toBeVisible();
  await expect(d.getByText(t.mats.big, { exact: true })).toHaveCount(0);
});

test('PDF їде в копії дерева й вертається з неї цілим', async ({ app, page }) => {
  const d = await form(app), file = pdf(['I', 'II']);
  await d.locator('input[type=file]').setInputFiles(file);
  await d.getByLabel(t.mats.name, { exact: true }).fill('Довідка');
  await d.getByRole('button', { name: t.form.save, exact: true }).click();
  await expect(d).toBeHidden();
  await page.getByRole('button', { name: t.menu.open, exact: true }).click();
  const [copy] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: t.menu.save, exact: true }).click()]);
  const text = readFileSync(await copy.path(), 'utf8');
  expect(Object.values((JSON.parse(text) as { files: Record<string, string> }).files).map((x) => x.split(';')[0]).sort()).toEqual(['data:application/pdf', 'data:image/jpeg']);
  await page.evaluate(() => { indexedDB.deleteDatabase('rodovid'); });
  await app.home();
  await page.getByLabel(t.start.file, { exact: true }).setInputFiles({ name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await app.ready();
  await page.goto('/#/t/own/materials');
  await page.locator('.tile').click();
  await page.getByRole('button', { name: t.mats.next, exact: true }).click();
  await expect(page.locator('.pic img')).toBeVisible();
  expect(await ink(page)).toBeGreaterThan(5);
});
