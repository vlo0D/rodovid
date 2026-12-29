import { DESK, expect, PHONE, surname, t, test, type App } from './app';

/** Рядок родича у вкладці «Родина» під заголовком. */
const kin = (app: App, title: string | RegExp, name: string) =>
  app.panel.getByRole('heading', { level: 3, name: title }).locator('xpath=following-sibling::ul[1]').getByRole('button', { name: new RegExp(name) });

for (const [where, size] of [['1300', DESK], ['390', PHONE]] as const) {
  test.describe(`${where} px`, () => {
    test.use({ viewport: size });

    test(`E01-REQ-02 — батько, мати, брат, дружина чи чоловік і дитина з’являються без перезавантаження (${where} px)`, async ({ app, page }) => {
      await app.own();
      await page.evaluate(() => { (window as never as { mark: number }).mark = 1; });
      const cases: [string, Parameters<App['fill']>[1], string, string][] = [
        [t.add.father, { given: 'Іван', surname: 'Левченко', birth: '1955' }, 'Іван', t.family.parents],
        [t.add.mother, { given: 'Марія', surname: 'Левченко', maiden: 'Гук', birth: '1957' }, 'Марія', t.family.parents],
        [t.add.sibling, { sex: 'Брат', given: 'Андрій', birth: '1982' }, 'Андрій Іванович', t.family.siblings],
        [t.add.spouse, { given: 'Олег', surname: 'Бойко', birth: '1984' }, 'Олег', t.family.husband],
        [t.add.child, { sex: 'Дочка', given: 'Софія', birth: '2012' }, 'Софія Олегівна', t.family.kidsOne],
      ];
      for (const [kind, v, shown, title] of cases) {
        await app.addTo('Оксана', kind, v);
        await expect(app.toast).toContainText('Додано');
        const one = app.person(shown);
        await expect(one, `${kind}: нового родича видно в дереві`).toBeVisible();
        await app.still();
        await expect(one, `${kind}: новий родич на екрані, а не за краєм (V-13)`).toBeInViewport();
        await app.tab(t.panel.family);
        await expect(kin(app, title, v.given!), `${kind}: стоїть у панелі під «${title}»`).toBeVisible();
      }
      expect(await page.evaluate(() => (window as never as { mark?: number }).mark), 'сторінка не перезавантажувалася').toBe(1);
    });
  });
}

test('E01-REQ-02 — додавання з порожнього місця «+ Батько» на самому дереві', async ({ app }) => {
  await app.own();
  await app.tree.getByRole('button', { name: t.tree.yours.father, exact: true }).click();
  const d = app.dialog(t.form.yours.father);
  await expect(surname(d), 'прізвище підказано, його можна стерти').toHaveValue('Левченко');
  await app.fill(d, { given: 'Іван' });
  await app.save(d);
  await expect(app.person('Іван')).toBeVisible();
  await expect(app.tree.getByRole('button', { name: t.tree.yours.father, exact: true })).toHaveCount(0);
  await expect(app.tree.getByRole('button', { name: '+ Батько батька', exact: true }), 'на новій картці вже є місця для її батьків').toBeVisible();
});

test('E01-REQ-02 — другий шлюб стоїть окремо, а дитина потрапляє саме до нього', async ({ app }) => {
  await app.own({ given: 'Оксана', surname: 'Левченко', birth: '1970', sex: 'Жінка' });
  await app.addTo('Оксана', t.add.spouse, { given: 'Олег', surname: 'Бойко' });
  await app.addTo('Оксана', t.add.child, { sex: 'Син', given: 'Марко', birth: '1995' });
  await app.addTo('Оксана', t.add.spouseMore, { given: 'Роман', surname: 'Гай' });
  await app.addTo('Оксана', t.add.childOf.m('Роман'), { sex: 'Дочка', given: 'Ніна', birth: '2005' });

  await expect(app.cardOf('Оксана').getByText('Перший шлюб', { exact: true })).toBeVisible();
  await expect(app.cardOf('Оксана').getByText('Другий шлюб', { exact: true })).toBeVisible();
  await app.tab(t.panel.family);
  const second = app.panel.locator('section').filter({ has: app.page.getByRole('heading', { name: 'Другий шлюб', exact: true }) });
  await expect(second.getByRole('button', { name: /Гай Роман/ })).toBeVisible();
  await expect(second.getByRole('button', { name: /Ніна/ })).toBeVisible();
  await expect(second.getByRole('button', { name: /Марко/ })).toHaveCount(0);
});

test('E01-REQ-02 — чоловік стає батьком дитини, яку додали раніше без нього', async ({ app }) => {
  await app.own();
  await app.addTo('Оксана', t.add.child, { sex: 'Дочка', given: 'Софія', surname: 'Бойко' });
  const d = await app.add(t.add.spouse);
  await expect(d.getByRole('checkbox', { name: t.form.adopt('Софія'), exact: true })).toBeChecked();
  await app.fill(d, { given: 'Олег', surname: 'Бойко' });
  await app.save(d);
  await app.person('Софія').click();
  await app.tab(t.panel.family);
  await expect(kin(app, t.family.parents, 'Оксана')).toBeVisible();
  await expect(kin(app, t.family.parents, 'Олег')).toBeVisible();
});

test('E01-REQ-02 — «Зберегти й додати ще» лишає форму й додає двох дітей поспіль', async ({ app }) => {
  await app.own();
  await app.open('Оксана');
  const d = await app.add(t.add.child);
  await app.fill(d, { sex: 'Син', given: 'Марко' });
  await d.getByRole('button', { name: t.form.saveMore, exact: true }).click();
  await expect(d.getByText('Додано: Левченко Марко. Хто ще?', { exact: true })).toBeVisible();
  await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('');
  await app.fill(d, { sex: 'Дочка', given: 'Ніна' });
  await app.save(d);
  await app.tab(t.panel.family);
  await expect(app.panel.getByRole('heading', { name: new RegExp(`^${t.family.kidsOne}`) }), 'діти однієї пари стоять разом, а не двома родинами').toHaveCount(1);
  await kin(app, t.family.kidsOne, 'Ніна').click();
  await expect(app.panelOf('Левченко Ніна')).toBeVisible();
  await expect(kin(app, t.family.siblings, 'Марко')).toBeVisible();
});

test('E01-REQ-02 — родича без імені можна зберегти кнопкою «Ім’я невідоме»', async ({ app }) => {
  await app.own();
  await app.open('Оксана');
  const d = await app.add(t.add.mother);
  await d.getByRole('button', { name: t.form.save, exact: true }).click();
  await expect(d.getByRole('status')).toContainText('Напишіть ім’я або прізвище');
  await d.getByRole('button', { name: t.form.unknown, exact: true }).click();
  await expect(d).toBeHidden();
  await expect(app.person(t.noName)).toBeVisible();
});

test('E01-REQ-03 — сестра без відомих батьків стає однією сім’єю з людиною, а доданий згодом батько спільний для обох', async ({ app }) => {
  await app.own();
  await app.open('Оксана');
  let d = await app.add(t.add.sibling);
  await expect(d.getByText(t.form.parentsUnknown, { exact: true })).toBeVisible();
  await app.fill(d, { sex: 'Сестра', given: 'Ганна', surname: 'Левченко' });
  await app.save(d);
  await expect(app.person('Ганна'), 'сестру видно в картці одразу').toBeVisible();
  await expect(app.cardOf('Оксана').getByRole('button', { name: '1 сестра: Левченко Оксана', exact: true })).toBeVisible();

  d = await app.add(t.add.father);
  await app.fill(d, { given: 'Іван', surname: 'Левченко' });
  await app.save(d);
  await app.person('Ганна').click();
  await expect(app.panelOf('Левченко Ганна')).toBeVisible();
  await app.tab(t.panel.family);
  await expect(kin(app, t.family.parents, 'Іван')).toBeVisible();
  await expect(kin(app, t.family.siblings, 'Оксана')).toBeVisible();
});

test('E01-REQ-03 — третя дитина, додана до сестри, теж у тій самій сім’ї', async ({ app }) => {
  await app.own();
  await app.addTo('Оксана', t.add.sibling, { sex: 'Сестра', given: 'Ганна' });
  await app.addTo('Ганна', t.add.sibling, { sex: 'Брат', given: 'Юрій' });
  await expect(app.cardOf('Оксана').getByRole('button', { name: '1 сестра, 1 брат: Левченко Оксана', exact: true })).toBeVisible();
  await expect(app.person('Юрій')).toBeVisible();
});

test('E01-REQ-02 — двоє дітей, доданих окремо й без другого з батьків, лишаються рідними', async ({ app }) => {
  await app.own();
  await app.addTo('Оксана', t.add.child, { sex: 'Син', given: 'Марко' });
  await app.addTo('Оксана', t.add.child, { sex: 'Дочка', given: 'Ніна' });
  await app.addTo('Оксана', t.add.spouse, { given: 'Олег', surname: 'Бойко' });
  await app.person('Марко').click();
  await app.tab(t.panel.family);
  await expect(kin(app, t.family.siblings, 'Ніна')).toBeVisible();
  await expect(kin(app, t.family.parents, 'Олег')).toBeVisible();
  await kin(app, t.family.siblings, 'Ніна').click();
  await expect(app.panelOf('Левченко Ніна')).toBeVisible();
  await expect(kin(app, t.family.parents, 'Олег')).toBeVisible();
});

test('E01-REQ-02 — форма питає «Хто батьки?» перед іменем, а для спільної лише мами не підставляє прізвища й імені батька', async ({ app }) => {
  await app.example();
  await app.open('Ірина Василівна');
  const d = await app.add(t.add.sibling);
  const ask = d.getByRole('group', { name: t.form.whichParents, exact: true });
  expect((await ask.boundingBox())!.y, 'запитання стоїть вище за ім’я').toBeLessThan((await d.getByLabel(t.form.given, { exact: true }).boundingBox())!.y);
  const patronymic = d.getByLabel(t.form.patronymic, { exact: true });
  await app.fill(d, { sex: 'Сестра' });
  // Прізвище від батька для сестри — дівоче
  const maiden = d.getByRole('textbox', { name: t.form.maidenF, exact: true });
  await expect(maiden).toHaveValue('Мельник');
  await expect(surname(d)).toHaveValue('');
  await expect(patronymic).toHaveValue('Василівна');
  await app.choose(ask, t.form.sharedOnly.f('Марія'));
  await expect(maiden).toHaveValue('');
  await expect(patronymic).toHaveValue('');
  await app.choose(ask, t.form.sharedOnly.m('Василь'));
  await expect(maiden).toHaveValue('Мельник');
  await expect(patronymic).toHaveValue('Василівна');
  // Що людина написала сама, зміна відповіді не стирає
  await app.choose(ask, t.form.sharedOnly.f('Марія'));
  await app.fill(d, { given: 'Лідія', surname: 'Гай' });
  await app.choose(ask, t.form.sharedOnly.m('Василь'));
  await expect(surname(d)).toHaveValue('Гай');
  await app.choose(ask, t.form.sharedOnly.f('Марія'));
  await app.save(d);
  await app.person('Лідія').click();
  await app.tab(t.panel.family);
  await expect(kin(app, t.family.parents, 'Марія')).toBeVisible();
  await expect(kin(app, t.family.parents, 'Василь')).toHaveCount(0);
});

test('прізвище від батьків: сестрі й дочці стає в дівоче, братові й синові — у прізвище', async ({ app }) => {
  await app.own({ given: 'Андрій', surname: 'Залізняк', sex: 'Чоловік' });
  await app.open('Андрій');
  const d = await app.add(t.add.child), box = (l: string) => d.getByRole('textbox', { name: l, exact: true });
  await app.fill(d, { sex: 'Дочка', given: 'Оля' });
  await expect(box(t.form.maidenF)).toHaveValue('Залізняк');
  await expect(box(t.form.surname)).toHaveValue('');
  await app.fill(d, { sex: 'Син' });
  await expect(box(t.form.surname)).toHaveValue('Залізняк');
  await app.fill(d, { sex: 'Дочка' });
  await app.save(d);
  // Прізвища після шлюбу не знаємо: називаємо за дівочим, без повтору в дужках
  await app.open('Оля Андріївна');
  const title = app.panel.getByRole('heading', { level: 2 });
  await expect(title).toHaveText('Залізняк Оля Андріївна');
  await app.panel.getByRole('button', { name: t.panel.edit, exact: true }).click();
  const e = app.dialog(t.form.titles.edit);
  await expect(e.getByRole('textbox', { name: t.form.surname, exact: true })).toHaveValue('');
  await e.getByRole('textbox', { name: t.form.surname, exact: true }).fill('Коваль');
  await app.save(e);
  await expect(title).toHaveText('Коваль (Залізняк) Оля Андріївна');
});

test('«Звідки це відомо?» — одне запитання: спершу «Знаю особисто», поле лише для чужих слів, і в ньому нічого чужого', async ({ app, page }) => {
  await app.own();
  await app.open('Оксана');
  const d = await app.add(t.add.mother);
  await app.fill(d, { given: 'Галина' });
  const more = () => page.getByRole('dialog').getByText(t.form.more, { exact: true }), who = () => page.getByRole('dialog').getByLabel(t.form.who, { exact: true });
  await more().click();
  await expect(app.radio(d, t.form.from.own)).toBeChecked();
  await expect(who()).toHaveCount(0);
  await app.choose(d, t.form.from.told);
  await expect(who()).toHaveValue('');
  await expect(who()).not.toHaveAttribute('placeholder');
  await who().fill('тітка Люда');
  await app.save(d);
  await app.open('Галина');
  await expect(app.panel).toContainText('тітка Люда');

  // Те саме видно, коли відкрити знову; «Знаю особисто» прибирає чужі слова
  const edit = async () => { await app.panel.getByRole('button', { name: t.panel.edit, exact: true }).click(); return app.dialog(t.form.titles.edit); };
  let e = await edit();
  await expect(app.radio(e, t.form.from.told)).toBeChecked();
  await expect(who()).toHaveValue('тітка Люда');
  await app.choose(e, t.form.from.own);
  await expect(who()).toHaveCount(0);
  await app.save(e);
  await expect(app.panel).not.toContainText('тітка Люда');
  e = await edit();
  await more().click();
  await expect(app.radio(e, t.form.from.own)).toBeChecked();
  await app.choose(e, t.form.from.guess);
  await app.save(e);
  await expect(app.panel).toContainText(t.status.hypothesis);
});

test('дружині й мамі стає прізвище чоловіка; чоловікові — прізвище дружини, лише коли воно не дівоче', async ({ app }) => {
  await app.own({ given: 'Андрій', surname: 'Криничний', sex: 'Чоловік' });
  await app.open('Андрій');
  let d = await app.add(t.add.spouse);
  await expect(surname(d)).toHaveValue('Кринична');
  await expect(d.getByRole('textbox', { name: t.form.maidenF, exact: true })).toHaveValue('');
  await app.fill(d, { sex: 'Партнер' });
  await expect(surname(d)).toHaveValue('');
  // Стерте чи вписане людиною назад не повертаємо
  await app.fill(d, { sex: 'Дружина', given: 'Людмила', surname: 'Гай' });
  await app.fill(d, { sex: 'Партнер' });
  await app.fill(d, { sex: 'Дружина' });
  await expect(surname(d)).toHaveValue('Гай');
  await app.fill(d, { surname: 'Кринична', maiden: 'Гай' });
  await app.save(d);
  // Її другий чоловік має своє прізвище
  await app.open('Людмила');
  d = await app.add(t.add.spouseMore);
  await expect(surname(d)).toHaveValue('');
  await app.fill(d, { given: 'Роман' });
  await app.save(d);
  // Тато вже є: мама — його дружина
  await app.addTo('Андрій', t.add.father, { given: 'Степан' });
  await app.open('Андрій');
  d = await app.add(t.add.mother);
  await expect(surname(d)).toHaveValue('Кринична');
  await app.fill(d, { given: 'Марія', maiden: 'Лис' });
  await app.save(d);
  await app.open('Марія');
  await expect(app.panel.getByRole('heading', { level: 2 })).toHaveText('Кринична (Лис) Марія');
});

test('чоловікові стає прізвище дружини, якщо вона вже записана за чоловіком', async ({ app }) => {
  await app.own({ given: 'Оксана', surname: 'Бойко', sex: 'Жінка' });
  await app.open('Оксана');
  let d = await app.add(t.add.spouse);
  // Одне прізвище може бути й дівочим: не вгадуємо
  await expect(surname(d)).toHaveValue('');
  await d.getByRole('button', { name: t.form.close, exact: true }).click();
  await app.panel.getByRole('button', { name: t.panel.edit, exact: true }).click();
  const e = app.dialog(t.form.titles.edit);
  await app.fill(e, { maiden: 'Гук' });
  await app.save(e);
  d = await app.add(t.add.spouse);
  await expect(surname(d)).toHaveValue('Бойко');
});

test('тата в дереві немає або його прізвища не знаємо — дітям стає прізвище мами, але не дівоче', async ({ app }) => {
  await app.own({ given: 'Лариса', surname: 'Калиніна', sex: 'Жінка' });
  await app.open('Лариса');
  let d = await app.add(t.add.child);
  const maiden = () => d.getByRole('textbox', { name: t.form.maidenF, exact: true });
  await app.fill(d, { sex: 'Син' });
  await expect(surname(d)).toHaveValue('Калинін');
  await app.fill(d, { sex: 'Дочка', given: 'Ірина' });
  await expect(maiden()).toHaveValue('Калиніна');
  await expect(surname(d)).toHaveValue('');
  await app.save(d);
  // Дочка записана лише за дівочим: прізвища її дітей не вгадуємо
  await app.open('Ірина');
  d = await app.add(t.add.child);
  await app.fill(d, { sex: 'Син', given: 'Марко' });
  await expect(surname(d)).toHaveValue('');
  await app.save(d);
  // Тато без прізвища
  await app.open('Лариса');
  d = await app.add(t.add.spouse);
  await app.fill(d, { given: 'Олег' });
  await app.save(d);
  await app.open('Олег');
  d = await app.add(t.add.child);
  await app.fill(d, { sex: 'Син' });
  await expect(surname(d)).toHaveValue('Калинін');
  await expect(d.getByLabel(t.form.patronymic, { exact: true })).toHaveValue('Олегович');
});
