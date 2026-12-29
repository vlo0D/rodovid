import AxeBuilder from '@axe-core/playwright';
import { DESK, expect, PHONE, t, test, type Page } from './app';
import { VIEWS } from './views';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.help} → ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} (${n.any[0]?.message ?? n.none[0]?.message ?? n.all[0]?.message ?? ''})`).join(' | ')}`);
}

for (const scheme of ['light', 'dark'] as const) for (const [px, size] of [['390', PHONE], ['1300', DESK]] as const) {
  test.describe(`${scheme}, ${px}`, () => {
    test.use({ viewport: size, colorScheme: scheme, contextOptions: { reducedMotion: 'reduce' } });
    for (const [name, open] of Object.entries(VIEWS)) {
      test(`E01-REQ-14 — axe: ${name} (${scheme === 'light' ? 'світла' : 'темна'} тема, ${px} px)`, async ({ app, page }) => {
        await open(app);
        await app.still();
        expect(await axe(page)).toEqual([]);
      });
    }
    test(`E01-REQ-14 — axe: повідомлення й смуга про незбережене (${scheme === 'light' ? 'світла' : 'темна'} тема, ${px} px)`, async ({ app, page }) => {
      await app.own();
      await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
      await app.addTo('Оксана', t.add.father, { given: 'Іван' });
      await expect(page.getByRole('alert')).toBeVisible();
      await expect(app.toast).toContainText('Додано');
      await app.still();
      expect(await axe(page)).toEqual([]);
    });
  });
}
test('E01-REQ-14 — axe: дерево «Списком» на комп’ютері', async ({ app, page }) => {
  await page.setViewportSize(DESK);
  await app.example();
  await page.getByRole('button', { name: t.tree.list, exact: true }).click();
  await expect(page.locator('.steps')).toBeVisible();
  await app.still();
  expect(await axe(page)).toEqual([]);
});
