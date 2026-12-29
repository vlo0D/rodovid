import { esc, expect, PHONE, t, test, type App, type Page } from './app';
import { ARK, records } from './views';

const materials = async (app: App) => { await app.page.getByRole('navigation', { name: t.nav.label }).getByRole('button', { name: new RegExp(`^${esc(t.nav.materials)}\\d*$`) }).click(); };
/** Смужка 1200 × 210, як вирізка одного запису зі сторінки: ліва половина біла, права сіра. */
const strip = (page: Page) => page.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 210;
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 210); g.fillStyle = '#999'; g.fillRect(600, 0, 600, 210);
  return c.toDataURL('image/png');
});
const box = (page: Page) => page.evaluate(() => {
  const p = document.querySelector('.pan')!, r = p.getBoundingClientRect(), i = document.querySelector('.pic')!.getBoundingClientRect();
  return { pan: { x: r.x, y: r.y, w: r.width, h: r.height }, pic: { x: i.x, y: i.y, w: i.width, h: i.height } };
});

test('запис без скана каже про це прямо й веде до першоджерела', async ({ app, page }) => {
  await app.load(records());
  await materials(app);
  await expect(page.locator('.tile')).toContainText(t.mats.noScan);
  await page.locator('.tile').click();
  const d = page.getByRole('dialog');
  await expect(d.getByText(t.mats.noScanHere, { exact: true })).toBeVisible();
  const a = d.getByRole('link', { name: t.mats.openAt('FamilySearch'), exact: true });
  await expect(a).toHaveAttribute('href', ARK);
  await expect(a).toHaveAttribute('target', '_blank');
  await expect(a).toHaveAttribute('rel', /noopener/);
  await expect(d, 'адреса вже на кнопці').not.toContainText('ark:');
  await expect(d).toContainText('плівка 001234567');
});

for (const [where, size] of [['390 px', PHONE], ['1300 px', { width: 1300, height: 850 }]] as const) {
  test.describe(where, () => {
    test.use({ viewport: size });
    test('скан спершу видно весь і посередині, торкання збільшує саме це місце, друге — знову показує весь', async ({ app, page }) => {
      await app.home();
      const img = await strip(page);
      await app.load(records({ file: { kind: 'stored', key: 'smuzhka' } }), { smuzhka: img });
      await materials(app);
      await expect(page.locator('.tile img')).toBeVisible();
      await page.locator('.tile').click();
      await expect(page.locator('.pic img')).toBeVisible();
      await expect(page.getByRole('link', { name: t.mats.wholeAt('FamilySearch'), exact: true })).toBeVisible();
      await app.still();
      const a = await box(page);
      expect(a.pic.x).toBeGreaterThanOrEqual(a.pan.x - 1);
      expect(a.pic.x + a.pic.w).toBeLessThanOrEqual(a.pan.x + a.pan.w + 1);
      expect(Math.abs(a.pic.y + a.pic.h / 2 - a.pan.y - a.pan.h / 2), 'посередині').toBeLessThanOrEqual(1);
      expect(a.pic.w / a.pic.h).toBeCloseTo(1200 / 210, 1);
      // Чверть ширини: ця точка картинки має лишитися під пальцем
      const x = a.pic.x + a.pic.w / 4, y = a.pic.y + a.pic.h / 2;
      await page.mouse.click(x, y);
      await app.still();
      const b = await box(page);
      expect(b.pic.w / a.pic.w).toBeGreaterThanOrEqual(1.9);
      expect(Math.abs(b.pic.x + b.pic.w / 4 - x), 'збільшене місце лишається під пальцем').toBeLessThanOrEqual(2);
      await page.getByRole('button', { name: t.mats.zoomIn, exact: true }).click();
      await app.still();
      expect((await box(page)).pic.w).toBeGreaterThan(b.pic.w);
      const c = await box(page);
      await page.mouse.click(c.pan.x + 60, c.pan.y + c.pan.h / 2);
      await app.still();
      expect((await box(page)).pic.w).toBeCloseTo(a.pic.w, 0);
      await expect(page.getByRole('button', { name: t.mats.zoomOut, exact: true })).toHaveCount(0);
    });
  });
}

test('скани вантажаться, коли до них догортали, а не всі одразу', async ({ app, page }) => {
  await app.home();
  const img = await strip(page), tree = records({ file: { kind: 'stored', key: 'k0' } }), one = tree.materials.zapys!;
  const ids = Array.from({ length: 80 }, (_, i) => i);
  await app.load({ ...tree, materials: Object.fromEntries(ids.map((i) => [`m${i}`, { ...one, id: `m${i}`, title: `Запис ${i}`, file: { kind: 'stored' as const, key: `k${i}` } }])) }, Object.fromEntries(ids.map((i) => [`k${i}`, img])));
  await materials(app);
  await expect(page.locator('.tile')).toHaveCount(80);
  await expect(page.locator('.tile img').first()).toBeVisible();
  await app.still();
  expect(await page.locator('.tile img').count()).toBeLessThan(60);
  await page.locator('.tile').last().scrollIntoViewIfNeeded();
  await expect(page.locator('.tile').last().locator('img')).toBeVisible();
});
