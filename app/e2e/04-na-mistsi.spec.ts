import { bring, DESK, expect, onPlace, PHONE, shift, t, tap, test, type App } from './app';

// Схема предків і список; те саме для родини вшир — у 20-rodyna-vshyr
test.use({ first: 'ancestors' });

/** Кнопка всередині картки людини за точною назвою. */
const on = (app: App, card: string, button: string | RegExp) => app.cardOf(card).getByRole('button', { name: button, exact: true });
const undoTop = (app: App) => app.page.getByRole('banner').getByRole('button', { name: t.tree.undo, exact: true });
const undoToast = (app: App) => app.toast.getByRole('button', { name: t.tree.undo, exact: true });
const close = (app: App) => app.panel.getByRole('button', { name: t.panel.close, exact: true }).click();
/** Предки: на схемі кнопка між картками, на сходинках «Батьки» в картці. */
const up = (app: App, name: string) => app.tree.getByRole('button', { name: new RegExp(`^(${t.tree.less}|ще \\d+, показати .+|${t.tree.parents}): ${name}$`) });
const addForm = async (app: App, kind: string, v: Parameters<App['fill']>[1]) => { const d = await app.add(kind); await app.fill(d, v); await app.save(d); };
const SIBS = '2 сестри, 1 брат', IRYNA = 'Ірина Василівна', ANDRII = 'Андрій Петрович';

/** Що робимо і чия картка має лишитися на місці. before виконується до заміру, картка card уже на екрані. */
interface Case { name: string; card: string; before?: (a: App) => Promise<unknown>; act: (a: App) => Promise<unknown>; /** desk — лише на комп'ютері: на телефоні аркуш затемнює дерево. */ only?: 'desk' }

const cases: Case[] = [
  { name: 'натиснути картку', card: 'andrii', act: async (a) => { await tap(a.person(ANDRII)); await expect(a.panel).toBeVisible(); } },
  { name: 'закрити панель', card: 'andrii', before: (a) => tap(a.person(ANDRII)), act: async (a) => { await close(a); await expect(a.panel).toBeHidden(); } },
  { name: 'натиснути іншу картку, коли панель уже відкрита', only: 'desk', card: 'iryna', before: (a) => tap(a.person(ANDRII)), act: async (a) => { await tap(a.person(IRYNA)); await expect(a.panelOf('Гончаренко Ірина Василівна')).toBeVisible(); } },
  { name: 'розгорнути братів і сестер', card: 'iryna', act: async (a) => { await tap(on(a, IRYNA, SIBS)); await expect(a.person('Бойко Оксана Василівна').or(a.person('Оксана Василівна'))).toBeVisible(); } },
  { name: 'згорнути братів і сестер', card: 'iryna', before: (a) => on(a, IRYNA, SIBS).click(), act: async (a) => { await tap(on(a, IRYNA, SIBS)); await expect(a.person('Оксана Василівна')).toHaveCount(0); } },
  { name: 'розгорнути дітей', card: 'olena', act: async (a) => { await tap(on(a, 'Олена Андріївна', '1 дитина')); await expect(a.person('Соломія Максимівна')).toBeVisible(); } },
  { name: 'розгорнути дітей від іншого шлюбу', card: 'vasyl', act: async (a) => { await tap(on(a, 'Василь Якович', '2 дитини')); await expect(a.person('Світлана Василівна')).toBeVisible(); } },
  { name: 'розгорнути родину тітки всередині картки', card: 'iryna', before: async (a) => { await on(a, IRYNA, SIBS).click(); await a.still(); await bring(a, 'iryna'); }, act: async (a) => { await tap(on(a, IRYNA, '2 дитини: Бойко Оксана Василівна')); await expect(a.person('Роман')).toBeVisible(); } },
  { name: 'згорнути предків', card: 'andrii', act: async (a) => { await tap(up(a, 'Гончаренко Андрій Петрович')); await expect(a.person('Петро Іванович')).toHaveCount(0); } },
  { name: 'розгорнути предків', card: 'andrii', before: (a) => up(a, 'Гончаренко Андрій Петрович').click(), act: async (a) => { await tap(up(a, 'Гончаренко Андрій Петрович')); await expect(a.person('Петро Іванович')).toBeVisible(); } },
  { name: 'згорнути предків нижчої картки', card: 'iryna', act: async (a) => { await tap(up(a, 'Гончаренко Ірина Василівна')); await expect(a.person('Василь Якович')).toHaveCount(0); } },
  { name: 'змінити ім’я на довге', card: 'andrii', before: (a) => a.open(ANDRII), act: async (a) => {
    await a.panel.getByRole('button', { name: t.panel.edit, exact: true }).click();
    const d = a.dialog(t.form.titles.edit);
    await a.fill(d, { given: 'Андрій-Олександр-Костянтин', patronymic: 'Петрович-Володимирович' });
    await a.save(d);
  } },
  { name: 'видалити брата', card: 'olena', before: async (a) => { await on(a, 'Олена Андріївна', '1 брат').click(); await a.open('Тарас Андрійович'); }, act: async (a) => {
    await a.panel.getByRole('button', { name: t.panel.remove, exact: true }).click();
    await a.page.getByRole('dialog').getByRole('button', { name: t.remove.yes, exact: true }).click();
    await expect(a.person('Тарас Андрійович')).toHaveCount(0);
  } },
  { name: 'повернути додане кнопкою в повідомленні', card: 'iryna', before: (a) => a.addTo(IRYNA, t.add.sibling, { sex: 'Брат', given: 'Юрій' }), act: async (a) => { await undoToast(a).click(); await expect(a.person('Юрій Васильович')).toHaveCount(0); } },
  { name: 'повернути додане кнопкою вгорі', card: 'iryna', before: async (a) => { await a.addTo(IRYNA, t.add.sibling, { sex: 'Брат', given: 'Юрій' }); await close(a); }, act: async (a) => { await undoTop(a).click(); await expect(a.person('Юрій Васильович')).toHaveCount(0); } },
  { name: 'повернути видалене', card: 'olena', before: async (a) => {
    await on(a, 'Олена Андріївна', '1 брат').click();
    await a.open('Тарас Андрійович');
    await a.panel.getByRole('button', { name: t.panel.remove, exact: true }).click();
    await a.page.getByRole('dialog').getByRole('button', { name: t.remove.yes, exact: true }).click();
  }, act: async (a) => { await undoToast(a).click(); await expect(a.person('Тарас Андрійович')).toBeVisible(); } },
  { name: 'зробити знову', card: 'iryna', before: async (a) => { await a.addTo(IRYNA, t.add.sibling, { sex: 'Брат', given: 'Юрій' }); await close(a); await undoTop(a).click(); }, act: async (a) => {
    await a.page.getByRole('button', { name: t.tree.redo, exact: true }).click();
    await expect(a.person('Юрій Васильович')).toBeVisible();
  } },
];
/** На телефоні аркуш закриває більшу частину екрана, тож додавання там перевіряємо окремо, з винятком. */
const adding: Case[] = [
  { name: 'додати брата', card: 'olena', before: (a) => a.open('Олена Андріївна'), act: (a) => addForm(a, t.add.sibling, { sex: 'Брат', given: 'Юрій' }) },
  { name: 'додати дитину', card: 'olena', before: (a) => a.open('Олена Андріївна'), act: (a) => addForm(a, t.add.child, { sex: 'Син', given: 'Марко' }) },
  { name: 'додати ще один шлюб', card: 'andrii', before: (a) => a.open(ANDRII), act: (a) => addForm(a, t.add.spouseMore, { given: 'Лідія', surname: 'Гай' }) },
];

for (const [where, size, list] of [['1300 px, схема', DESK, [...cases, ...adding]], ['390 px, сходинки', PHONE, cases.filter((c) => !c.only)], ['390 px, схема', PHONE, cases.filter((c) => !c.only)]] as const) {
  test.describe(where, () => {
    test.use({ viewport: size });
    for (const c of list) {
      test(`E01-REQ-04 — картка стоїть: ${c.name} (${where})`, async ({ app }) => {
        await app.example();
        if (where === '390 px, схема') await app.look('scheme');
        if (size === PHONE && await app.byId(c.card).count()) await bring(app, c.card);
        await c.before?.(app);
        await app.still();
        if (size === PHONE) await bring(app, c.card);
        onPlace(await shift(app, c.card, async () => { await c.act(app); }));
      });
    }
  });
}

test.describe('винятки, описані в INV-1', () => {
  test('E01-REQ-04 — картку, яку закрила б панель, дерево показує й зсувається лише настільки, наскільки треба (1300 px)', async ({ app, page }) => {
    await page.setViewportSize(DESK);
    await app.example();
    const card = app.cardOf('Семен'), was = (await card.boundingBox())!;
    const s = await shift(app, 'semen', async () => { await tap(app.person('Семен')); await expect(app.panel).toBeVisible(); });
    const now = (await card.boundingBox())!, edge = (await app.panel.boundingBox())!.x;
    expect(was.x + was.width, 'без зсуву панель закрила б картку').toBeGreaterThan(edge);
    expect(now.x + now.width, 'картку видно повністю').toBeLessThanOrEqual(edge);
    expect(edge - (now.x + now.width), 'зайвого зсуву немає').toBeLessThanOrEqual(16);
    expect(Math.abs(s.y), 'угору чи вниз дерево не рухалося').toBeLessThanOrEqual(2);
  });

  test('E01-REQ-04 — натиснутий дід стоїть і поруч із панеллю: три покоління вміщаються (1280 px)', async ({ app, page }) => {
    await page.setViewportSize({ width: 1280, height: 852 });
    await app.example();
    onPlace(await shift(app, 'petro', async () => {
      await app.person('Петро Іванович').click();
      await expect(app.panelOf('Гончаренко Петро Іванович')).toBeVisible();
    }));
  });

  test('E01-REQ-19 — фото відкривається в панелі, а дерево не ворушиться (1280 px)', async ({ app, page }) => {
    await page.setViewportSize({ width: 1280, height: 852 });
    await app.example();
    const before = (await app.cardOf('Петро Іванович').boundingBox())!;
    onPlace(await shift(app, 'petro', async () => {
      await app.person('Петро Іванович').click();
      await expect(app.panel.getByRole('button', { name: 'Фото: Весілля Петра й Ганни', exact: true })).toBeVisible();
    }));
    expect((await app.cardOf('Петро Іванович').boundingBox())!.height, 'картка в дереві не виросла').toBeCloseTo(before.height, 0);
    await app.panel.getByRole('button', { name: 'Фото: Весілля Петра й Ганни', exact: true }).click();
    await expect(app.dialog('Весілля Петра й Ганни')).toBeVisible();
  });

  test('E01-REQ-04 — натиснута картка, обрізана нижнім краєм дерева, теж стоїть: панель її не закриває (1300 px)', async ({ app, page }) => {
    await page.setViewportSize({ ...DESK, height: 772 });
    await app.example();
    const card = (await app.cardOf('Марія Федорівна').boundingBox())!;
    expect(card.y, 'верх картки на екрані').toBeLessThan(772 - 35);
    expect(card.y + card.height, 'низ картки за краєм').toBeGreaterThan(772);
    onPlace(await shift(app, 'mariia', async () => {
      await page.mouse.click(card.x + 60, card.y + 30);
      await expect(app.panelOf('Мельник Марія Федорівна')).toBeVisible();
    }));
  });

  test('E01-REQ-04 — картка під аркушем піднімається лише настільки, щоб її було видно (390 px)', async ({ app, page }) => {
    await page.setViewportSize(PHONE);
    await app.example();
    const card = app.cardOf(ANDRII);
    await tap(app.person(ANDRII));
    await expect(app.panel).toBeVisible();
    await app.still();
    const now = (await card.boundingBox())!, edge = (await app.panel.boundingBox())!.y, top = (await page.locator('.steps').boundingBox())!.y;
    expect(now.y, 'верх картки не сховався під панеллю інструментів').toBeGreaterThanOrEqual(top);
    await expect(app.person(ANDRII).getByText(ANDRII, { exact: true })).toBeInViewport();
    expect(edge - (now.y + now.height), 'зайвого зсуву немає').toBeLessThanOrEqual(16);
    expect(edge, 'ім’я видно над аркушем').toBeGreaterThan(now.y + 60);
  });

  for (const c of adding) {
    test(`E01-REQ-04 — ${c.name}: новий рядок видно над аркушем, зайвого зсуву немає (390 px)`, async ({ app, page }) => {
      await page.setViewportSize(PHONE);
      await app.example();
      await bring(app, c.card);
      await c.before!(app);
      const s = await shift(app, c.card, async () => { await c.act(app); });
      const who = { 'додати брата': 'Юрій Андрійович', 'додати дитину': 'Марко Максимович', 'додати ще один шлюб': 'Гай Лідія' }[c.name]!;
      const row = (await app.person(who).boundingBox())!, edge = (await app.panel.boundingBox())!.y;
      expect(row.y + row.height, 'нового родича видно над аркушем').toBeLessThanOrEqual(edge);
      if (Math.abs(s.y) > 2) expect(edge - (row.y + row.height), 'зсув не більший, ніж треба, щоб показати рядок').toBeLessThanOrEqual(24);
      expect(Math.abs(s.x)).toBeLessThanOrEqual(2);
    });
  }
});

test.describe('складніші випадки', () => {
  const remove = async (app: App, name: string) => {
    await app.panel.getByRole('button', { name: t.panel.remove, exact: true }).click();
    await app.page.getByRole('dialog').getByRole('button', { name: t.remove.yes, exact: true }).click();
    await expect(app.person(name)).toHaveCount(0);
  };
  for (const [where, size] of [['1300 px', DESK], ['390 px', PHONE]] as const) {
    test(`E01-REQ-04 — видалити людину між поколіннями: на її місці стоїть «Ім’я невідоме» (${where})`, async ({ app, page }) => {
      await page.setViewportSize(size);
      await app.example();
      await bring(app, 'vasyl', 60);
      await app.open('Василь Якович');
      onPlace(await shift(app, 'vasyl', () => remove(app, 'Василь Якович')));
      await expect(app.byId('vasyl')).toContainText(t.noName);
    });
    test(`E01-REQ-04 — видалити крайню картку: її дитина, найближчий видимий родич, стоїть (${where})`, async ({ app, page }) => {
      await page.setViewportSize(size);
      await app.example();
      if (size === PHONE) await up(app, 'Гончаренко Ганна Семенівна').click();
      await bring(app, 'hanna', 60);
      await app.open('Семен');
      onPlace(await shift(app, 'hanna', () => remove(app, 'Семен')));
    });
  }
  test('E01-REQ-04 — додати батька з порожнього місця: картка дитини стоїть (1300 px)', async ({ app, page }) => {
    await page.setViewportSize(DESK);
    await app.own();
    const me = await app.tree.locator('[data-p]').first().getAttribute('data-p');
    onPlace(await shift(app, me!, async () => {
      await tap(app.tree.getByRole('button', { name: t.tree.yours.father, exact: true }));
      const d = app.dialog(t.form.yours.father);
      await app.fill(d, { given: 'Іван' });
      await app.save(d);
      await expect(app.person('Іван')).toBeVisible();
    }));
  });
  test('E01-REQ-04 — додати батька з порожнього місця: картка дитини стоїть (390 px)', async ({ app, page }) => {
    await page.setViewportSize(PHONE);
    await app.own();
    const me = await app.tree.locator('[data-p]').first().getAttribute('data-p');
    onPlace(await shift(app, me!, async () => {
      await tap(app.tree.getByRole('button', { name: t.tree.yours.mother, exact: true }));
      const d = app.dialog(t.form.yours.mother);
      await app.fill(d, { given: 'Марія' });
      await app.save(d);
      await expect(app.person('Марія')).toBeVisible();
    }));
  });
  for (const [where, size] of [['1300 px, «Списком»', DESK], ['390 px', PHONE]] as const) {
    test(`E01-REQ-04 — згорнути нижню картку, коли дерево прокручено до кінця (${where})`, async ({ app, page }) => {
      await page.setViewportSize(size);
      await app.example();
      if (size === DESK) await page.getByRole('button', { name: t.tree.list, exact: true }).click();
      const toggle = up(app, 'Мельник Марія Федорівна');
      if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
      await expect(app.person('Тетяна')).toBeVisible();
      // До кінця, але так, щоб картку, яку згортаємо, було видно
      await page.locator('.steps').evaluate((e) => { e.scrollTop = e.scrollHeight; });
      const y = (await app.cardOf('Марія Федорівна').boundingBox())!.y, top = (await page.locator('.steps').boundingBox())!.y;
      if (y < top) await bring(app, 'mariia', 4);
      onPlace(await shift(app, 'mariia', async () => { await tap(toggle); await expect(app.person('Тетяна')).toHaveCount(0); }));
    });
  }
  test('E01-REQ-04 — додати сестру й одразу повернути, нічого не прокручуючи: картка стоїть (390 px)', async ({ app, page }) => {
    await page.setViewportSize(PHONE);
    await app.example();
    await bring(app, 'iryna');
    await on(app, IRYNA, SIBS).click();
    await app.addTo(IRYNA, t.add.sibling, { sex: 'Сестра', given: 'Юлія' });
    await expect(app.person('Юлія Василівна')).toBeVisible();
    onPlace(await shift(app, 'iryna', async () => { await undoToast(app).click(); await expect(app.person('Юлія Василівна')).toHaveCount(0); }));
  });
  test('E01-REQ-04 — вимірювач справжній: навмисний зсув на 3 px помічає', async ({ app, page }) => {
    await page.setViewportSize(DESK);
    await app.example();
    const s = await shift(app, 'olena', async () => { await page.locator('.scroll').evaluate((e) => { e.scrollTop += 3; }); });
    expect(Math.abs(s.y)).toBeCloseTo(3, 0);
    expect(() => onPlace(s)).toThrow();
  });
});
