import { asFile, expect, t, test, type App, type Page, type Tree } from './app';

/** Фото 640 × 420, яке можна впізнати: намальоване в самій сторінці. */
async function photo(page: Page, name = 'vesillia.png') {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 420;
    const g = c.getContext('2d')!, l = g.createLinearGradient(0, 0, 640, 420);
    l.addColorStop(0, '#a43'); l.addColorStop(1, '#38a'); g.fillStyle = l; g.fillRect(0, 0, 640, 420); g.fillStyle = '#fff'; g.fillRect(200, 100, 240, 220);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  return { name, mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') };
}
async function addPhoto(app: App, title: string) {
  await app.tab(t.panel.materials);
  await app.panel.getByRole('button', { name: t.panel.addMat, exact: true }).click();
  const d = app.dialog(t.mats.formTitle);
  await d.locator('input[type=file]').setInputFiles(await photo(app.page));
  await expect(d.locator('img.prev')).toBeVisible();
  await d.getByLabel(t.mats.name, { exact: true }).fill(title);
  await d.getByLabel(t.mats.year, { exact: true }).fill('1958');
  await d.getByRole('button', { name: t.form.save, exact: true }).click();
  await expect(d).toBeHidden();
}
const menu = async (app: App) => { await app.page.getByRole('button', { name: t.menu.open, exact: true }).click(); return app.dialog(t.menu.title); };
interface File { format: string; tree: Tree; files: Record<string, string> }
async function download(app: App, press: () => Promise<void>): Promise<File> {
  const [d] = await Promise.all([app.page.waitForEvent('download'), press()]);
  expect(d.suggestedFilename()).toMatch(/^rodovid-\d{4}-\d\d-\d\d\.json$/);
  const chunks: string[] = [];
  const s = (await d.createReadStream()) as unknown as AsyncIterable<{ toString(e: 'latin1'): string }>;
  for await (const c of s) chunks.push(c.toString('latin1'));
  return JSON.parse(decodeURIComponent(escape(chunks.join('')))) as File;
}
const filesKept = (page: Page) => page.evaluate(() => new Promise<number>((ok, no) => {
  const q = indexedDB.open('rodovid');
  q.onerror = () => no(q.error);
  q.onsuccess = () => { const g = q.result.transaction('files').objectStore('files').count(); g.onsuccess = () => { ok(g.result); q.result.close(); }; };
}));

test('E01-REQ-10 — додане, змінене й видалене лишається після перезавантаження', async ({ app, page }) => {
  await app.own();
  await app.addTo('Оксана', t.add.father, { given: 'Іван', birth: 'близько 1955' });
  await app.addTo('Оксана', t.add.mother, { given: 'Марія', maiden: 'Гук' });
  await app.stored((s) => s.undo.length === 2);
  await page.reload();
  await expect(app.person('Іван')).toContainText('бл. 1955');
  await expect(app.person('Марія')).toContainText('Гук');

  await app.open('Марія');
  await app.panel.getByRole('button', { name: t.panel.remove, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: t.remove.yes, exact: true }).click();
  await expect(app.person('Марія')).toHaveCount(0);
  await app.stored((s) => s.undo.length === 3);
  await page.reload();
  await expect(app.person('Іван')).toBeVisible();
  await expect(app.person('Марія')).toHaveCount(0);
});

test('E01-REQ-10 — рішення щодо знахідки лишається після перезавантаження', async ({ app, page }) => {
  await app.example();
  await page.getByRole('navigation', { name: t.nav.label }).getByRole('button', { name: /^Знахідки/ }).click();
  await page.locator('li.fact').nth(1).getByRole('button', { name: t.finds.yes, exact: true }).click();
  await app.stored((s) => s.undo.length === 1, 'example');
  await page.reload();
  await expect(page.locator('li.fact').nth(1)).toContainText(t.finds.yesDone);
});

for (const [name, stub] of [
  ['заборонене', () => { Object.defineProperty(window, 'indexedDB', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } }); }],
  ['мовчить', () => { IDBFactory.prototype.open = () => new EventTarget() as never; }],
] as const) {
  test(`E01-REQ-10 — сховище ${name}: попереджаємо до введення й пропонуємо файл`, async ({ app, page }) => {
    await page.addInitScript(stub);
    await app.home();
    await expect(page.getByText('Цей браузер не збереже зміни після закриття вкладки.', { exact: true }), 'попередження ще до того, як людина щось ввела').toBeVisible();
    await app.own();
    await app.addTo('Оксана', t.add.father, { given: 'Іван' });
    await expect(app.person('Іван'), 'працювати можна далі').toBeVisible();
    await expect(page.getByText('Цей браузер не збереже зміни після закриття вкладки.', { exact: true })).toBeVisible();
    const f = await download(app, () => page.getByRole('button', { name: t.menu.save, exact: true }).click());
    expect(Object.keys(f.tree.persons)).toHaveLength(2);
  });
}

test('E01-REQ-10 — місце скінчилося посеред роботи: смуга вгорі, зміна не губиться, повтор зберігає', async ({ app, page }) => {
  await app.own();
  await app.stored();
  await page.evaluate(() => {
    const w = window as never as { put: IDBObjectStore['put'] };
    w.put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await app.addTo('Оксана', t.add.father, { given: 'Іван' });
  const bar = page.getByRole('alert').filter({ hasText: 'Не вдалося зберегти.' });
  await expect(bar).toBeVisible();
  await expect(bar.getByRole('button', { name: t.menu.save, exact: true })).toBeVisible();
  await expect(app.person('Іван')).toBeVisible();
  await page.evaluate(() => { IDBObjectStore.prototype.put = (window as never as { put: IDBObjectStore['put'] }).put; });
  await bar.getByRole('button', { name: 'Спробувати ще раз', exact: true }).click();
  await expect(bar).toHaveCount(0);
  await app.stored((s) => Object.keys(s.tree.persons).length === 2);
  await page.reload();
  await expect(app.person('Іван')).toBeVisible();
});

test('E01-REQ-10 — дерево, змінене в іншій вкладці, показуємо свіжим і пояснюємо (S-3)', async ({ app, context }) => {
  await app.own();
  await app.stored();
  const other = new (app.constructor as new (p: Page) => App)(await context.newPage());
  await other.page.goto('/#/t/own/tree');
  await expect(other.person('Оксана')).toBeVisible();
  await app.addTo('Оксана', t.add.father, { given: 'Іван' });
  await expect(other.person('Іван')).toBeVisible();
  await expect(other.toast).toContainText('Дерево змінено в іншій вкладці. Показуємо свіже.');
});

test('E01-REQ-11 — зберегти файлом, стерти, відкрити знову: те саме дерево з тим самим фото', async ({ app, page }) => {
  await app.own();
  await app.addTo('Оксана', t.add.father, { given: 'Іван', birth: 'весна 1933' });
  await app.addTo('Оксана', t.add.sibling, { sex: 'Сестра', given: 'Ганна', birth: 'до 1990' });
  await app.open('Оксана');
  await addPhoto(app, 'Весілля батьків');
  await expect(app.panel.getByRole('img', { name: 'Весілля батьків', exact: true })).toBeVisible();

  const before = await download(app, async () => (await menu(app)).getByRole('button', { name: t.menu.save, exact: true }).click());
  expect(before.format).toBe('rodovid');
  expect(Object.keys(before.files)).toHaveLength(1);

  const m = app.dialog(t.menu.title);
  await m.getByRole('button', { name: 'Стерти моє дерево', exact: true }).click();
  await expect(m).toContainText(t.menu.wipeSure);
  await m.getByRole('button', { name: 'Стерти назавжди', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Почати своє дерево', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Почати своє дерево', exact: true }), 'дерева справді немає').toBeVisible();

  await page.getByLabel(t.start.file, { exact: true }).setInputFiles(asFile(before));
  await expect(app.person('Іван')).toContainText('весна 1933');
  await page.getByRole('navigation', { name: t.nav.label }).getByRole('button', { name: /^Матеріали/ }).click();
  const img = page.getByRole('main').getByRole('img', { name: 'Весілля батьків', exact: true });
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((e: HTMLImageElement) => [e.naturalWidth, e.naturalHeight])).toEqual([640, 420]);

  const after = await download(app, async () => (await menu(app)).getByRole('button', { name: t.menu.save, exact: true }).click());
  expect(after.tree).toEqual(before.tree);
  expect(after.files).toEqual(before.files);
});

test('E01-REQ-11 — файл відкривається в іншому браузері й переживає там перезавантаження', async ({ app, browser, page }) => {
  await app.own();
  await app.open('Оксана');
  await addPhoto(app, 'Весілля батьків');
  await expect(app.panel.getByRole('img', { name: 'Весілля батьків', exact: true })).toBeVisible();
  const f = await download(app, async () => (await menu(app)).getByRole('button', { name: t.menu.save, exact: true }).click());
  const ctx = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const there = new (app.constructor as new (p: Page) => App)(await ctx.newPage());
  await there.load(f.tree, f.files);
  await there.stored();
  await there.page.reload();
  await there.open('Оксана');
  await there.tab(t.panel.materials);
  await expect(there.panel.getByRole('img', { name: 'Весілля батьків', exact: true })).toBeVisible();
  await ctx.close();
});

test('E01-REQ-11 — чужий або пошкоджений файл: пояснюємо й не чіпаємо нинішнє дерево', async ({ app }) => {
  await app.own();
  const kept = await app.stored();
  const m = await menu(app);
  for (const [bad, text] of [
    [asFile('не json'), t.menu.badFile], [asFile({ hello: 1 }), t.menu.badFile], [asFile({ format: 'rodovid', tree: { ...kept.tree, me: 'nema' } }), t.menu.badFile],
    [asFile({ format: 'rodovid', tree: { ...kept.tree, schemaVersion: 99 } }), t.menu.newerFile],
  ] as const) {
    await m.getByLabel(t.menu.load, { exact: true }).setInputFiles(bad);
    await expect(m.getByRole('alert')).toHaveText(text);
  }
  expect((await app.stored()).tree).toEqual(kept.tree);
});

test('E01-REQ-11 — «Стерти назавжди» прибирає з браузера й фото', async ({ app, page }) => {
  await app.own();
  await app.open('Оксана');
  await addPhoto(app, 'Весілля батьків');
  await app.stored((s) => Object.keys(s.tree.materials).length === 1);
  expect(await filesKept(page)).toBe(1);
  const m = await menu(app);
  await m.getByRole('button', { name: 'Стерти моє дерево', exact: true }).click();
  await m.getByRole('button', { name: 'Стерти назавжди', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Почати своє дерево', exact: true })).toBeVisible();
  await expect.poll(() => filesKept(page), { message: 'фото лишилося у сховищі браузера' }).toBe(0);
});

for (const where of ['на початку', 'у прикладі'] as const) {
  test(`E01-REQ-11 — файл, відкритий ${where}, не замінює моє дерево без попередження`, async ({ app, page }) => {
    await app.own();
    const mine = await app.stored();
    const other: Tree = { ...mine.tree, id: 'inshe', title: 'Чуже дерево' };
    if (where === 'на початку') await app.home(); else { await app.example(); await menu(app); }
    const load = page.getByLabel(where === 'на початку' ? t.start.file : t.menu.load, { exact: true });
    const file = asFile({ format: 'rodovid', tree: other, files: {} });
    const ask = page.getByRole('dialog', { name: t.menu.swap, exact: true });
    await load.setInputFiles(file);
    await expect(ask).toContainText('Чуже дерево');
    await ask.getByRole('button', { name: t.menu.swapNo, exact: true }).click();
    await expect(ask).toHaveCount(0);
    expect((await app.stored()).tree).toEqual(mine.tree);
    await load.setInputFiles(file);
    await ask.getByRole('button', { name: t.menu.swapYes, exact: true }).click();
    await app.stored((x) => x.tree.id === 'inshe');
  });
}
