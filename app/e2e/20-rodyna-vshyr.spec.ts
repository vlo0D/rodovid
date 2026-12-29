import { stressFamily } from '../src/core/fixtures';
import { bring, DESK, expect, onPlace, PHONE, shift, t, tap, test, VIEW, type App, type Page } from './app';

/** Дерево вшир — вигляд, який людина бачить першим: покоління рядами, подружжя в одній рамці (AD-18). */
const unit = (app: App, name: string) => app.cardOf(name).first();
const fold = (app: App, text: string, who: string) => app.tree.getByRole('button', { name: `${text}: ${who}`, exact: true });
const row = (app: App, name: string) => unit(app, name).getAttribute('data-row');
const close = (app: App) => app.panel.getByRole('button', { name: t.panel.close, exact: true }).click();
const boxes = (page: Page) => page.locator('.unit').evaluateAll((e) => e.map((x) => { const r = x.getBoundingClientRect(); return { who: x.querySelector('.gn')?.textContent, l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
const IRYNA = 'Гончаренко Ірина Василівна', ANDRII = 'Гончаренко Андрій Петрович', SIBS = '2 сестри, 1 брат';

for (const [where, viewport] of [['1300 px', DESK], ['390 px', PHONE]] as const) test.describe(`родина вшир, ${where}`, () => {
  test.use({ viewport });

  test(`подружжя стоїть в одній рамці й підписане, брат — в окремій (${where})`, async ({ app, page }) => {
    await app.example();
    await expect(page.locator(VIEW.family)).toBeVisible();
    const me = unit(app, 'Олена Андріївна');
    await expect(me.locator('.cell.mate')).toContainText('Максим Ігорович');
    await expect(me.locator('.cell.mate .kin')).toHaveText('Чоловік');
    await expect(me).not.toContainText('Тарас');
    await expect(unit(app, 'Тарас Андрійович').locator('.kin')).toHaveText('Брат');
    await expect(unit(app, 'Тарас Андрійович').locator('.mate')).toHaveCount(0);
  });

  test(`тітка в ряду батьків, її діти — у вашому ряду, і все видно від початку (${where})`, async ({ app }) => {
    await app.example();
    const mine = await row(app, 'Олена Андріївна'), up = await row(app, 'Андрій Петрович');
    expect([await row(app, 'Тарас Андрійович'), await row(app, 'Роман'), await row(app, 'Юлія')]).toEqual([mine, mine, mine]);
    expect(await row(app, 'Оксана Василівна')).toBe(up);
    expect((await unit(app, 'Оксана Василівна').boundingBox())!.x, 'мамина сестра праворуч від мами').toBeGreaterThan((await unit(app, 'Ірина Василівна').boundingBox())!.x);
    for (const name of [t.tree.mineGen, t.tree.gens[1]!]) await expect(app.tree.getByRole('list', { name, exact: true })).toHaveCount(1);
  });

  test(`розгорнуто все — рамки не накладаються, друге натискання вертає як було (${where})`, async ({ app, page }) => {
    await app.load(stressFamily());
    const was = await page.locator('.unit').count(), tools = page.getByRole('group', { name: t.tree.tools, exact: true });
    const all = [t.family.siblings, viewport === DESK ? t.tree.allGens : t.tree.shortGens].map((name) => tools.getByRole('button', { name, exact: true }));
    for (const b of all) await b.click();
    await app.still();
    const got = await boxes(page);
    expect(got.length).toBeGreaterThan(was);
    for (const a of got) for (const b of got) if (a !== b) expect(a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1, `${a.who} і ${b.who}`).toBe(true);
    for (const b of all) await b.click();
    await app.still();
    expect(await page.locator('.unit').count()).toBe(was);
  });

  test(`«Умістити на екран» показує всіх, і їх не закриває перемикач (${where})`, async ({ app, page }) => {
    await app.example();
    await page.getByRole('button', { name: t.tree.fit, exact: true }).click();
    await app.still();
    const v = (await page.locator('.scroll').boundingBox())!, low = viewport === PHONE ? (await page.locator('.mode').boundingBox())!.y : v.y + v.height;
    for (const b of await boxes(page)) { expect(b.l, b.who!).toBeGreaterThanOrEqual(v.x - 1); expect(b.r, b.who!).toBeLessThanOrEqual(v.x + v.width + 1); expect(b.t, b.who!).toBeGreaterThanOrEqual(v.y - 1); expect(b.b, b.who!).toBeLessThanOrEqual(low + 1); }
  });

  test(`дерево від іншої людини стоїть на ній, її дітей видно, «Назад» вертає (${where})`, async ({ app, page }) => {
    await app.example();
    const root = app.tree.locator('.cell.root .main'), me = await root.getAttribute('data-p');
    await page.getByRole('searchbox', { name: t.search.label, exact: true }).fill('Василь Якович');
    await page.locator('.res').getByRole('button').first().click();
    await app.panel.getByRole('button', { name: t.panel.from, exact: true }).click();
    await expect(root).toHaveAttribute('data-p', 'vasyl');
    await app.still();
    await expect(root).toBeInViewport();
    await expect(app.person('Ірина Василівна')).toBeVisible();
    await expect(app.tree.getByRole('list', { name: t.tree.below[0]!, exact: true })).toHaveCount(1);
    await page.goBack();
    await expect(root).toHaveAttribute('data-p', me!);
  });

  /** Що робимо і чия рамка має лишитися на місці (INV-1). */
  const cases: [string, string, (a: App) => Promise<unknown>, ((a: App) => Promise<unknown>)?][] = [
    ['натиснути людину', 'andrii', async (a) => { await tap(a.person('Андрій Петрович')); await expect(a.panel).toBeVisible(); }],
    ['закрити панель', 'andrii', async (a) => { await close(a); await expect(a.panel).toBeHidden(); }, (a) => tap(a.person('Андрій Петрович'))],
    ['згорнути братів і сестер', 'iryna', async (a) => { await tap(fold(a, SIBS, IRYNA)); await expect(a.person('Оксана Василівна')).toHaveCount(0); }],
    ['розгорнути братів і сестер', 'iryna', async (a) => { await tap(fold(a, SIBS, IRYNA)); await expect(a.person('Оксана Василівна')).toHaveCount(1); }, (a) => fold(a, SIBS, IRYNA).click()],
    ['згорнути дітей', 'olena', async (a) => { await tap(fold(a, '1 дитина', 'Вербицький Максим Ігорович')); await expect(a.person('Соломія Максимівна')).toHaveCount(0); }],
    ['розгорнути дітей від іншого шлюбу', 'vasyl', async (a) => { await tap(fold(a, '2 дитини', 'Мельник Надія')); await expect(a.person('Світлана Василівна')).toHaveCount(1); }],
    ['згорнути предків', 'andrii', async (a) => { await tap(fold(a, t.tree.less, ANDRII)); await expect(a.person('Петро Іванович')).toHaveCount(0); }, async (a) => { await tap(a.person('Андрій Петрович')); await close(a); }],
    ['розгорнути предків', 'andrii', async (a) => { await tap(fold(a, t.tree.parents, ANDRII)); await expect(a.person('Петро Іванович')).toHaveCount(1); }, async (a) => { await tap(a.person('Андрій Петрович')); await close(a); await fold(a, t.tree.less, ANDRII).click(); }],
    ['видалити брата', 'olena', async (a) => { await a.panel.getByRole('button', { name: t.panel.remove, exact: true }).click(); await a.page.getByRole('dialog').getByRole('button', { name: t.remove.yes, exact: true }).click(); await expect(a.person('Тарас Андрійович')).toHaveCount(0); }, (a) => a.open('Тарас Андрійович')],
    ['повернути видалене', 'olena', async (a) => { await a.toast.getByRole('button', { name: t.tree.undo, exact: true }).click(); await expect(a.person('Тарас Андрійович')).toHaveCount(1); }, async (a) => { await a.open('Тарас Андрійович'); await a.panel.getByRole('button', { name: t.panel.remove, exact: true }).click(); await a.page.getByRole('dialog').getByRole('button', { name: t.remove.yes, exact: true }).click(); }],
  ];
  for (const [name, id, act, before] of cases) test(`E01-REQ-04 — рамка стоїть: ${name} (родина, ${where})`, async ({ app }) => {
    await app.example();
    await bring(app, id, 30);
    await before?.(app);
    await app.still();
    if (viewport === PHONE && !(await app.panel.isVisible())) await bring(app, id, 30);
    onPlace(await shift(app, id, async () => { await act(app); }));
  });

  test(`доданого брата видно одразу, поруч у тому самому ряду (${where})`, async ({ app, page }) => {
    await app.example();
    await app.addTo('Андрій Петрович', t.add.sibling, { sex: 'Брат', given: 'Юрій' });
    await app.still();
    const b = (await app.person('Юрій Петрович').boundingBox())!, p = (await app.panel.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    if (viewport === PHONE) expect(b.y + Math.min(b.height, 60)).toBeLessThanOrEqual(p.y); else expect(b.x + b.width).toBeLessThanOrEqual(p.x);
    expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(await row(app, 'Юрій Петрович')).toBe(await row(app, 'Андрій Петрович'));
  });
});

test.describe('родина вшир, з клавіатури', () => {
  test.use({ viewport: DESK });
  test('стрілки ведуть до батьків, назад і вбік, Home — до «Ви»', async ({ app, page }) => {
    await app.example();
    const now = () => page.evaluate(() => (document.activeElement as HTMLElement).dataset.p);
    await app.tree.locator('.cell.root .main').focus();
    await page.keyboard.press('ArrowRight');
    expect(await now()).toBe('taras');
    await page.keyboard.press('ArrowUp');
    expect(await now()).toBe('iryna');
    await page.keyboard.press('ArrowLeft');
    expect(await now()).toBe('andrii');
    await page.keyboard.press('Home');
    expect(await now()).toBe('olena');
    await page.keyboard.press('ArrowDown');
    expect(await now()).toBe('maksym');
  });
});

test.describe('родина вшир, телефон', () => {
  test.use({ viewport: PHONE });
  test('спершу родина, «Ви» й батьки цілком; вибраний вигляд лишається після оновлення сторінки', async ({ app, page }) => {
    await app.example();
    for (const name of ['Олена Андріївна', 'Андрій Петрович', 'Ірина Василівна']) await expect(app.person(name), name).toBeInViewport({ ratio: 0.99 });
    for (const kind of ['list', 'scheme', 'family'] as const) {
      await app.look(kind);
      await page.reload();
      await app.ready();
      await expect(page.locator(VIEW[kind])).toBeVisible();
    }
  });
  test('найменший телефон: перемикач цілком на екрані, кнопки завбільшки з палець', async ({ app, page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await app.example();
    for (const b of await page.locator('.mode button, .zoom button').all()) {
      const r = (await b.boundingBox())!;
      expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(320);
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(43.9);
    }
  });
  test('поворот телефона лишає вигляд, розгорнуте й людину на екрані (V-12)', async ({ app, page }) => {
    await app.example();
    await app.open('Оксана Василівна');
    for (const size of [{ width: 844, height: 390 }, PHONE]) {
      await page.setViewportSize(size);
      await expect(page.locator(VIEW.family)).toBeVisible();
      await app.still();
      await expect(app.person('Оксана Василівна')).toBeInViewport();
    }
  });
});
