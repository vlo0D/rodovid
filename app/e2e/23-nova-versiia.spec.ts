import type { Page } from '@playwright/test';
import { DESK, expect, PHONE, t, test } from './app';

/** Сервер уже віддає новішу сторінку; сама вона відкривається як завжди. */
const released = (page: Page) => page.route((u) => u.pathname === '/', async (route) => {
  if (route.request().resourceType() !== 'fetch') return route.fallback();
  const r = await route.fetch();
  return route.fulfill({ response: r, body: (await r.text()).replace(/assets\/index-[\w-]+\.js/, 'assets/index-NOVA.js') });
});
const turn = (page: Page, v: 'hidden' | 'visible') => page.evaluate((x) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x });
  document.dispatchEvent(new Event('visibilitychange'));
}, v);
/** Людина пішла в інше вікно на стільки хвилин і повернулася. */
const away = async (page: Page, minutes: number) => { await turn(page, 'hidden'); await page.clock.runFor(minutes * 60_000); await turn(page, 'visible'); };
/** Позначка живе, доки сторінку не перевантажили. */
const mark = (page: Page) => page.evaluate(() => { (window as { old?: boolean }).old = true; });
const old = (page: Page) => page.evaluate(() => (window as { old?: boolean }).old === true);
/** Встигла б і відповідь сервера, і саме оновлення. */
const same = async (page: Page, why: string) => { await new Promise((r) => setTimeout(r, 700)); expect(await old(page), why).toBe(true); };

for (const size of [PHONE, DESK]) test.describe(`${size.width} px`, () => {
  test.use({ viewport: size });

  test('після перерви нова версія відкривається сама, розгорнуте лишається', async ({ app, page }) => {
    await page.clock.install();
    await app.example();
    await page.getByRole('button', { name: /поколін/i }).first().click();
    await app.still();
    const cards = await page.locator('.main').count();
    await mark(page);
    await away(page, 20);
    await same(page, 'версія та сама');
    await released(page);
    await away(page, 3);
    await same(page, 'перерва коротка: людина ще за роботою');
    await away(page, 20);
    await expect.poll(() => old(page).catch(() => true)).toBe(false);
    await app.ready();
    await expect(page.locator('.main')).toHaveCount(cards);
  });
});

test('посеред форми сторінка не оновлюється, після збереження — за наступної перерви', async ({ app, page }) => {
  await page.clock.install();
  await app.example();
  await app.open('Андрій Петрович');
  const d = await app.add(t.add.child);
  await app.fill(d, { given: 'Марко' });
  await released(page);
  await mark(page);
  await away(page, 20);
  await same(page, 'форму відкрито');
  await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('Марко');
  await app.save(d);
  await expect(app.person('Марко')).toBeVisible();
  await away(page, 20);
  await expect.poll(() => old(page).catch(() => true)).toBe(false);
  await app.ready();
  await expect(app.person('Марко')).toBeVisible();
});
