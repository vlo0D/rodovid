import { readFileSync } from 'node:fs';
import type { Browser } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { sampleTree } from '../../src/data/sample';
import { pdf } from '../pdf';
import { App, asFile, expect, PHONE, t, test, type Page } from '../app';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
/** Приклад родини зі справжнім знімком: перевіряємо й перенесення файлів. */
const family = () => {
  const tree = { ...sampleTree('uk'), proposals: {} }, id = 'foto-test';
  tree.materials = { ...tree.materials, [id]: { id, type: 'photo', title: 'Фото з альбому', checked: true, people: [tree.me], file: { kind: 'stored', key: 'foto-test-key' } } };
  return { tree, files: { 'foto-test-key': PIXEL } };
};
let n = 0;
const post = () => `rodych-${Date.now()}-${process.pid ?? 0}-${n++}@example.test`;
const PASS = 'вишня біля хати';
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });

async function account(page: Page, name: string, email = post()) {
  const up = page.getByLabel(t.cloud.name, { exact: true });
  await expect(page.getByLabel(t.cloud.email, { exact: true })).toBeVisible();
  if (!(await up.isVisible())) await button(page, t.cloud.none).click();
  await up.fill(name);
  await page.getByLabel(t.cloud.email, { exact: true }).fill(email);
  await page.getByLabel(t.cloud.password, { exact: true }).fill(PASS);
  await button(page, t.cloud.create).click();
  return email;
}
/** Поки вантажиться список дерев, кнопка файла недоступна; setInputFiles цього не помічає. */
async function pick(page: Page, file: Parameters<ReturnType<Page['locator']>['setInputFiles']>[0]) {
  const input = page.getByLabel(t.start.file, { exact: true });
  await expect(input).toBeEnabled();
  await input.setInputFiles(file);
}
/** Власник із деревом на сервері, завантаженим із файла. */
async function owner(app: App) {
  const { page } = app;
  await page.goto('/');
  await account(page, 'Олена');
  await expect(button(page, t.cloud.leave)).toBeVisible();
  await pick(page, asFile({ format: 'rodovid', ...family() }));
  await app.ready();
  await expect(page).toHaveURL(/#\/t\/[\da-f-]{36}\/tree/);
}
async function linkFor(page: Page, who: RegExp) {
  await button(page, t.menu.open).click();
  await button(page, t.cloud.kin).click();
  await button(page, t.cloud.invite).click();
  await page.getByRole('dialog').getByRole('listitem').getByRole('button', { name: who }).click();
  const url = await page.getByLabel(t.cloud.link, { exact: true }).inputValue();
  await page.goto(page.url().replace(/\?.*/, ''));
  return url;
}
/** Інша людина зі своїм телефоном. */
async function relative(browser: Browser, viewport = PHONE) {
  const c = await browser.newContext({ viewport, locale: 'uk-UA' }), app = new App(await c.newPage()), noise: string[] = [];
  app.page.on('pageerror', (e) => noise.push(e.message));
  return { app, page: app.page, noise };
}
const addChild = async (app: App, to: string, given: string) => { await app.byId(to).click(); const d = await app.add(t.add.child); await app.fill(d, { given }); await app.save(d); };
const parentOf = (sex: 'm' | 'f') => { const s = sampleTree('uk'); return Object.values(s.links).find((l) => l.child === s.me && l.parent && s.persons[l.parent]!.sex === sex)!.parent!; };
const nice = async (page: Page) => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);

test('двоє рідних на одному дереві: запрошення, кожен бачить себе, правки доходять в обидва боки', async ({ app, page, browser }) => {
  test.slow();
  await owner(app);
  const me = sampleTree('uk').me, mother = parentOf('f'), url = await linkFor(page, /Ірина Василівна/);
  const mom = await relative(browser);
  await mom.page.goto(url);
  await expect(mom.page.getByRole('heading', { level: 1 })).not.toHaveText(t.start.title);
  await nice(mom.page);
  const email = await account(mom.page, 'Мама Ірина');
  await mom.app.ready();
  await expect(mom.app.byId(mother).locator('.kin')).toHaveText(t.you);
  await expect(app.byId(me).locator('.kin')).toHaveText(t.you);

  await addChild(app, me, 'Зірка');
  await expect(mom.page.locator('.toast')).toContainText('Олена', { timeout: 15_000 });
  await mom.page.getByRole('searchbox', { name: t.search.label, exact: true }).fill('Зірка');
  await expect(mom.page.locator('.res li')).toHaveCount(1);
  await mom.page.getByRole('searchbox', { name: t.search.label, exact: true }).fill('');

  await addChild(mom.app, mother, 'Промінь');
  await expect(page.locator('.toast')).toContainText('Мама Ірина', { timeout: 15_000 });
  await page.reload();
  await app.ready();
  await expect(app.byId(me).locator('.kin')).toHaveText(t.you);
  for (const x of ['Зірка', 'Промінь']) { await page.getByRole('searchbox', { name: t.search.label, exact: true }).fill(x); await expect(page.locator('.res li')).toHaveCount(1); }
  expect(mom.noise).toEqual([]);

  // Те саме посилання вдруге веде просто в дерево: і маму, і власницю
  for (const p of [mom, { app, page }]) {
    await p.page.goto('about:blank');
    await p.page.goto(url);
    await p.app.ready();
    await expect(p.page).toHaveURL(/#\/t\/[\da-f-]{36}\/tree/);
  }
  // На іншому пристрої мама спершу входить, і дерево відкривається саме
  const laptop = await relative(browser, { width: 1300, height: 800 });
  await laptop.page.goto(url);
  await expect(laptop.page.getByText(t.cloud.again)).toBeVisible();
  await expect(laptop.page.getByText(t.cloud.stale)).toHaveCount(0);
  await nice(laptop.page);
  await laptop.page.getByLabel(t.cloud.email, { exact: true }).fill(email);
  await laptop.page.getByLabel(t.cloud.password, { exact: true }).fill(PASS);
  await button(laptop.page, t.cloud.enter).click();
  await laptop.app.ready();
  await expect(laptop.app.byId(mother).locator('.kin')).toHaveText(t.you);
  expect(laptop.noise).toEqual([]);

  // Посилання на одну людину: іншому не відкриє
  const third = await relative(browser);
  await third.page.goto(url);
  await expect(third.page.getByText(t.cloud.newLink)).toBeVisible();
  await account(third.page, 'Чужа людина');
  await expect(third.page.getByText(t.cloud.stale)).toBeVisible();
});

test('правки одночасно: жодна не губиться', async ({ app, page, browser }) => {
  test.slow();
  await owner(app);
  const me = sampleTree('uk').me, father = parentOf('m'), url = await linkFor(page, /Андрій Петрович/), dad = await relative(browser, { width: 1300, height: 850 });
  await dad.page.goto(url);
  await account(dad.page, 'Тато');
  await dad.app.ready();
  // Обоє зберігають поверх тієї самої версії: другий отримує відмову й накладає свою зміну
  const form = async (a: App, to: string, given: string) => { await a.byId(to).click(); const d = await a.add(t.add.child); await a.fill(d, { given }); return d.getByRole('button', { name: t.form.save, exact: true }); };
  const [x, y] = await Promise.all([form(app, me, 'Перша'), form(dad.app, father, 'Другий')]);
  await Promise.all([x.click(), y.click()]);
  for (const p of [page, dad.page]) for (const name of ['Перша', 'Другий']) await expect(async () => {
    await p.getByRole('searchbox', { name: t.search.label, exact: true }).fill(name);
    await expect(p.locator('.res li')).toHaveCount(1, { timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByText(t.bar.failed)).toHaveCount(0);
});

test('чужий за адресою дерева нічого не бачить, а прибраний родич втрачає доступ', async ({ app, page, browser }) => {
  test.slow();
  await owner(app);
  const tree = page.url(), url = await linkFor(page, /Ірина Василівна/);
  const alien = await relative(browser);
  await alien.page.goto(tree);
  await account(alien.page, 'Чужий');
  await expect(alien.page.getByText(t.cloud.closed)).toBeVisible();
  await expect(alien.app.tree).toHaveCount(0);

  const mom = await relative(browser);
  await mom.page.goto(url);
  await account(mom.page, 'Мама');
  await mom.app.ready();
  await button(page, t.menu.open).click();
  await button(page, t.cloud.kin).click();
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(2);
  await nice(page);
  await button(page, `${t.cloud.remove}: Мама`).click();
  await button(page, t.cloud.remove).click();
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(1);
  await expect(mom.page.getByText(t.cloud.closed)).toBeVisible({ timeout: 15_000 });
});

test('дерево з браузера стає спільним разом зі знімком, зберігається файлом і відкривається з нього', async ({ app, page }) => {
  // Дерево, заведене в браузері ще без входу
  await page.goto('/#/t/example/tree');
  await app.ready();
  await button(page, t.menu.open).click();
  await page.getByLabel(t.menu.load, { exact: true }).setInputFiles(asFile({ format: 'rodovid', ...family() }));
  await expect(page).toHaveURL(/#\/t\/own\/tree/);
  await app.ready();
  await page.goto('/');
  await expect(button(page, t.start.cont)).toBeVisible();
  await account(page, 'Олена');
  await button(page, t.cloud.move).click();
  await app.ready();
  await expect(page).toHaveURL(/#\/t\/[\da-f-]{36}\/tree/);
  await page.getByRole('navigation', { name: t.nav.label }).getByRole('button', { name: new RegExp(`^${t.nav.materials}`) }).click();
  await expect(page.getByRole('img', { name: 'Фото з альбому' })).toBeVisible();

  await button(page, t.menu.open).click();
  const wait = page.waitForEvent('download');
  await button(page, t.menu.save).click();
  const path = await (await wait).path();
  await page.goto('/');
  await expect(button(page, t.cloud.move)).toHaveCount(0);
  await nice(page);
  await pick(page, path);
  await app.ready();
  await page.goto('/');
  await expect(page.locator('.btn.two')).toHaveCount(2);
  // Стерти для всіх
  await page.locator('.btn.two').first().click();
  await app.ready();
  await button(page, t.menu.open).click();
  await button(page, t.cloud.drop).click();
  await button(page, t.cloud.drop).last().click();
  await expect(page.locator('.btn.two')).toHaveCount(1);
});

test('перший екран — одразу вхід, без зайвих кнопок', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel(t.cloud.email, { exact: true })).toBeVisible();
  await expect(page.locator('main form').getByRole('button')).toHaveText(['', t.cloud.enter, t.cloud.google, t.cloud.none]); // перша — око в полі пароля
  await expect(page.locator('main input')).toHaveCount(2);
  await nice(page);
  // Google вимкнули на сервері: кнопки немає
  await page.route('**/auth/v1/settings', (r) => r.fulfill({ json: { external: { email: true, google: false } } }));
  await page.reload();
  await expect(button(page, t.cloud.enter)).toBeVisible();
  await expect(button(page, t.cloud.google)).toHaveCount(0);
});

test('вхід: помилки словами, вихід закриває дерево', async ({ app, page, noise }) => {
  await owner(app);
  const tree = page.url();
  await page.goto('/');
  await button(page, t.cloud.leave).click();
  await expect(button(page, t.cloud.enter)).toBeVisible();
  await page.goto(tree);
  await page.getByLabel(t.cloud.email, { exact: true }).fill('nemaie@example.test');
  await page.getByLabel(t.cloud.password, { exact: true }).fill('zovsim-ne-toi');
  await button(page, t.cloud.enter).click();
  await expect(page.getByRole('alert')).toHaveText(t.cloud.errors.wrong);
  await button(page, t.cloud.none).click();
  await page.getByLabel(t.cloud.name, { exact: true }).fill('Я');
  await page.getByLabel(t.cloud.password, { exact: true }).fill('1234567');
  await button(page, t.cloud.create).click();
  await expect(page.getByRole('alert')).toHaveText(t.cloud.errors.weak);
  noise.length = 0; // відмову сервера браузер сам пише в консоль
});

test('вхід через Google: із запрошення одразу в дерево, відмова й збій повертають на те саме місце', async ({ app, page, browser }) => {
  test.slow();
  await owner(app);
  const url = await linkFor(page, /Андрій Петрович/), dad = await relative(browser), google = '**/auth/v1/authorize**';
  await dad.page.goto(url);
  const site = dad.page.url().replace(/#.*/, '');
  // Передумав на сторінці Google: знову запрошення, без докорів
  await dad.page.route(google, (r) => r.fulfill({ status: 302, headers: { location: `${site}?error=access_denied&error_description=no` } }), { times: 1 });
  await button(dad.page, t.cloud.google).click();
  await dad.page.waitForURL(url);
  await expect(button(dad.page, t.cloud.google)).toBeVisible();
  await expect(dad.page.getByRole('alert')).toHaveCount(0);
  // Чужий або старий код нікого не впускає
  await dad.page.route(google, (r) => r.fulfill({ status: 302, headers: { location: `${site}?code=chuzhyi` } }), { times: 1 });
  await button(dad.page, t.cloud.google).click();
  await expect(dad.page.getByRole('alert')).toHaveText(t.cloud.noGoogle);
  await expect(dad.page).toHaveURL(url);
  await nice(dad.page);

  await button(dad.page, t.cloud.google).click();
  await dad.app.ready();
  await expect(dad.page).toHaveURL(/\/#\/t\/[\da-f-]{36}\/tree/);
  await expect(dad.app.byId(parentOf('m')).locator('.kin')).toHaveText(t.you);
  await dad.page.reload();
  await dad.app.ready();
  await button(page, t.menu.open).click();
  await button(page, t.cloud.kin).click();
  await expect(page.getByRole('dialog').getByRole('listitem').filter({ hasText: 'Тато з Google' })).toHaveCount(1);
  expect(dad.noise).toEqual([]);
});

test('запрошення можна і надіслати, і скопіювати: збій системного вікна нічого не ламає', async ({ app, page, context }) => {
  test.slow();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // Системного вікна в тесті немає: пишемо, що сайт йому передав
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: ShareData) => { const w = window as unknown as { sent: ShareData[]; fail?: string }; (w.sent ??= []).push(d); if (w.fail) throw new DOMException('no', w.fail); } }); });
  await owner(app);
  const buffer = () => page.evaluate(() => navigator.clipboard.readText()), fail = (name?: string) => page.evaluate((x) => { (window as unknown as { fail?: string }).fail = x; void navigator.clipboard.writeText('порожньо'); }, name);
  await button(page, t.menu.open).click();
  await button(page, t.cloud.kin).click();
  await button(page, t.cloud.invite).click();
  await page.getByRole('dialog').getByRole('listitem').getByRole('button', { name: /Андрій Петрович/ }).click();
  const url = await page.getByLabel(t.cloud.link, { exact: true }).inputValue();
  await nice(page);

  await fail();
  await button(page, t.cloud.send).click();
  const sent = await page.evaluate(() => (window as unknown as { sent: ShareData[] }).sent);
  expect(sent).toEqual([{ title: t.app, text: expect.stringContaining(t.cloud.letter('').slice(0, 10)), url }]);
  // Людина закрила вікно: мовчимо, буфер не чіпаємо
  await fail('AbortError');
  await button(page, t.cloud.send).click();
  await expect(button(page, t.cloud.copy)).toBeVisible();
  expect(await buffer()).toBe('порожньо');
  // Вікно не відкрилося: посилання вже в буфері
  await fail('NotAllowedError');
  await button(page, t.cloud.send).click();
  await expect(button(page, t.cloud.copied)).toBeVisible();
  expect(await buffer()).toBe(url);
  await fail();
  await button(page, t.cloud.copied).click();
  await expect.poll(buffer).toBe(url);
});

test('запрошення відкрили просто в месенджері: Google звідти не впускає, тож підказуємо інший браузер, а пошта працює', async ({ app, page, browser }) => {
  test.slow();
  await owner(app);
  const url = await linkFor(page, /Андрій Петрович/);
  const c = await browser.newContext({ viewport: PHONE, locale: 'uk-UA', permissions: ['clipboard-read', 'clipboard-write'], userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' });
  const dad = new App(await c.newPage());
  await dad.page.goto(url);
  await button(dad.page, t.cloud.google).click();
  await expect(dad.page.getByRole('alert')).toHaveText(t.cloud.inApp(true));
  await expect(dad.page).toHaveURL(url);
  expect(await dad.page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  await account(dad.page, 'Тато');
  await dad.ready();
  await expect(dad.byId(parentOf('m')).locator('.kin')).toHaveText(t.you);
});

test('пароль можна побачити й знову сховати, набране й курсор лишаються', async ({ page }) => {
  await page.goto('/');
  const field = page.getByLabel(t.cloud.password, { exact: true });
  await field.fill(PASS);
  await expect(field).toHaveAttribute('type', 'password');
  await button(page, t.cloud.show).click();
  await expect(field).toHaveAttribute('type', 'text');
  await expect(field).toHaveValue(PASS);
  await expect(field).toBeFocused();
  await nice(page);
  const [box, eye] = await Promise.all([field.boundingBox(), button(page, t.cloud.hide).boundingBox()]);
  expect(eye!.width).toBeGreaterThanOrEqual(44);
  expect(eye!.y).toBeGreaterThanOrEqual(box!.y);
  expect(eye!.y + eye!.height).toBeLessThanOrEqual(box!.y + box!.height);
  await button(page, t.cloud.hide).click();
  await expect(field).toHaveAttribute('type', 'password');
});

test('видно, хто додав родича; про завантажених файлом рядка немає', async ({ app, page, browser }) => {
  test.slow();
  await owner(app);
  const me = sampleTree('uk').me, mother = parentOf('f'), url = await linkFor(page, /Ірина Василівна/), mom = await relative(browser);
  await mom.page.goto(url);
  await account(mom.page, 'Мама Ірина');
  await mom.app.ready();
  const day = new Date().toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric' });
  /** Братів і сестер на схемі згорнуто, тож шукаємо за іменем. */
  const seek = async (name: string) => { await page.getByRole('searchbox', { name: t.search.label, exact: true }).fill(name); await page.locator('.res li button').first().click(); await expect(app.panel.getByRole('heading', { level: 2 })).toContainText(name); };
  await addChild(mom.app, mother, 'Промінь');
  await mom.page.keyboard.press('Escape');
  await expect(mom.app.panel).toHaveCount(0);
  await mom.app.open('Промінь');
  await expect(mom.app.panel.getByText(t.panel.added(undefined, day), { exact: true })).toBeVisible();

  await expect(page.locator('.toast')).toContainText('Мама Ірина', { timeout: 15_000 });
  await seek('Промінь');
  await expect(app.panel.getByText(t.panel.added('Мама Ірина', day), { exact: true })).toBeVisible();
  await expect(app.panel.getByText(t.panel.byYou), 'чужі слова не видаємо за свої').toHaveCount(0);
  expect((await new AxeBuilder({ page }).include('.panel').withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map((v) => v.id)).toEqual([]);
  // Людина з файла: автора немає, навіть якщо її видалили й повернули
  await app.byId(me).click();
  await expect(app.panel.locator('.by')).toHaveCount(0);
  await app.open('Петро Іванович');
  await app.panel.getByRole('button', { name: t.panel.remove, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: t.panel.remove, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await button(page, t.tree.undo).first().click();
  await page.reload();
  await app.ready();
  await seek('Промінь');
  await expect(app.panel.locator('.by')).toHaveText(t.panel.added('Мама Ірина', day));
  await app.open('Петро Іванович');
  await expect(app.panel.locator('.by')).toHaveCount(0);
  expect(mom.noise).toEqual([]);
});

test('назву спільного дерева змінює власник, рідні бачать нову', async ({ app, page, browser }) => {
  test.slow();
  await owner(app);
  const url = await linkFor(page, /Ірина Василівна/), mom = await relative(browser);
  await mom.page.goto(url);
  await account(mom.page, 'Мама Ірина');
  await mom.app.ready();
  await button(mom.page, t.menu.open).click();
  await expect(mom.page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${t.menu.trees}`) })).toBeVisible();
  await expect(mom.page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${t.menu.rename}`) }), 'назва одна на всіх').toHaveCount(0);
  await mom.page.keyboard.press('Escape');

  await button(page, t.menu.open).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${t.menu.rename}`) }).click();
  const box = page.getByRole('textbox', { name: t.menu.rename, exact: true });
  await expect(box).toHaveValue('Родина Олени');
  await nice(page);
  await box.fill('  Наш   рід ');
  await box.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.brand')).toHaveText('Наш рід');
  await expect(mom.page.locator('.brand')).toHaveText('Наш рід', { timeout: 15_000 });
  // Порожня назва — звичайна
  await button(page, t.menu.open).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${t.menu.rename}`) }).click();
  await box.fill('');
  await box.press('Enter');
  await expect(page.locator('.brand')).toHaveText(t.start.mine);
  await expect(mom.page.locator('.brand')).toHaveText(t.start.mine, { timeout: 15_000 });
  await page.reload();
  await app.ready();
  await expect(page.locator('.brand')).toHaveText(t.start.mine);
  expect(mom.noise).toEqual([]);
});

test('PDF у спільному дереві: рідні гортають сторінки й завантажують сам файл', async ({ app, page, browser }) => {
  test.slow();
  await owner(app);
  const link = await linkFor(page, /Ірина Василівна/), file = pdf(['I', 'II']);
  await page.goto(page.url().replace(/#.*/, '') + page.url().match(/#\/t\/[^/]+/)![0] + '/materials');
  await button(page, t.mats.add).click();
  const d = app.dialog(t.mats.formTitle);
  await d.locator('input[type=file]').setInputFiles(file);
  await d.getByLabel(t.mats.name, { exact: true }).fill('Довідка з архіву');
  await button(page, t.form.save).click();
  await expect(d).toBeHidden();

  const kin = await relative(browser);
  await kin.page.goto(link);
  await account(kin.page, 'Марта');
  await kin.app.ready();
  await kin.page.goto(kin.page.url().match(/^[^#]*#\/t\/[^/]+/)![0] + '/materials');
  await kin.page.locator('.tile').filter({ hasText: 'Довідка з архіву' }).click();
  await button(kin.page, t.mats.next).click();
  await expect(kin.page.getByText('2 з 2', { exact: true })).toBeVisible();
  await expect(kin.page.locator('.pic img')).toBeVisible();
  const [got] = await Promise.all([kin.page.waitForEvent('download'), button(kin.page, t.mats.savePdf).click()]);
  expect(readFileSync(await got.path()).equals(file.buffer)).toBe(true);
  expect(kin.noise).toEqual([]);
});
