import { expect, t, test } from './app';

test.describe('дати словами', () => {
  const dates: [string, string, string][] = [
    ['близько 1890', '1885–1895 роки', 'бл. 1890'],
    ['до 1914', 'не пізніше 1913 року', 'до 1914'],
    ['1887-1890', '', '1887–1890'],
    ['27031902', '', '1902'],
    ['березень 1902', 'Зрозуміли як: 03.1902', '1902'],
    ['весна 1933', 'Дату не розпізнали. Збережемо так, як ви написали.', 'весна 1933'],
    ['31.02.1900', 'Такої дати немає. Перевірте день і місяць.', '31.02.1900'],
    ['27.03.85', 'Допишіть рік повністю, наприклад 27.03.1985.', '27.03.85'],
  ];
  for (const [typed, hint, shown] of dates) {
    test(`E01-REQ-05 — «${typed}»: форма показує, як зрозуміла, і зберігає`, async ({ app, page }) => {
      await app.own({ given: 'Оксана', surname: 'Левченко' });
      await app.open('Оксана');
      const d = await app.add(t.add.father);
      await app.fill(d, { given: 'Іван', birth: typed });
      if (hint) await expect(d.getByText(hint, { exact: true })).toBeVisible(); else await expect(d.locator('small')).toHaveCount(0);
      await app.save(d);
      await expect(app.person('Іван')).toContainText(shown);
      await app.stored((s) => Object.keys(s.tree.persons).length === 2);
      await page.reload();
      await expect(app.person('Іван')).toContainText(shown);
      // Нерозпізнане повертається у форму слово в слово
      if (/^(Дату|Такої|Допишіть)/.test(hint)) {
        await app.open('Іван');
        await app.panel.getByRole('button', { name: t.panel.edit, exact: true }).click();
        await expect(app.dialog(t.form.titles.edit).getByRole('textbox', { name: new RegExp(`^${t.form.birth}`) })).toHaveValue(typed);
      }
    });
  }
  test('E01-REQ-05 — звичайний рік зберігається без зайвих пояснень', async ({ app }) => {
    await app.own({ given: 'Оксана' });
    await app.open('Оксана');
    const d = await app.add(t.add.mother);
    await app.fill(d, { given: 'Марія', birth: '1957' });
    await expect(d.locator('small')).toHaveCount(0);
    await app.save(d);
    await expect(app.person('Марія')).toContainText('1957');
  });
});

test.describe('набір дати', () => {
  test('самі цифри: рік лишається роком, повна дата отримує крапки, недописане не сварить', async ({ app, page }) => {
    await app.home();
    await page.getByRole('button', { name: t.start.own, exact: true }).click();
    const d = app.dialog(t.start.who), field = d.getByLabel(t.form.birth, { exact: true }), h = await d.boundingBox();
    await expect(field).toHaveAttribute('inputmode', 'numeric');
    await expect(d.getByRole('combobox'), 'свою дату людина знає: списку немає').toHaveCount(0);
    await field.pressSequentially('1985');
    await expect(field).toHaveValue('1985');
    await field.press('ControlOrMeta+a');
    await field.pressSequentially('27031985', { delay: 40 });
    await expect(field).toHaveValue('27.03.1985');
    expect(await d.boundingBox(), 'вікно не стрибало').toEqual(h);
    // Правка всередині не переставляє курсор
    await field.evaluate((e: HTMLInputElement) => e.setSelectionRange(0, 0));
    await field.press('Delete');
    await field.pressSequentially('1');
    await expect(field).toHaveValue('17.03.1985');
  });
  test('«близько», «до», «після», «між» — зі списку в самому полі', async ({ app, page }) => {
    await app.own({ given: 'Оксана' });
    await app.open('Оксана');
    const d = await app.add(t.add.father), field = d.getByRole('textbox', { name: t.form.birth, exact: true }), how = d.getByRole('combobox', { name: t.form.how }).first();
    await app.fill(d, { given: 'Іван' });
    await how.selectOption(t.form.hows.about);
    await expect(field).toBeFocused();
    await page.keyboard.type('1890');
    await expect(field).toHaveValue('близько 1890');
    await expect(d.getByText('1885–1895 роки', { exact: true })).toBeVisible();
    await how.selectOption(t.form.hows.before);
    await expect(field).toHaveValue('до 1890');
    await how.selectOption(t.form.hows.between);
    await expect(field).toBeFocused();
    await page.keyboard.type('1895');
    await expect(field).toHaveValue('між 1890 і 1895');
    await expect(how).toHaveValue('between');
    await how.selectOption(t.form.hows.exact);
    await expect(field).toHaveValue('1890');
    // Саме слово без дати не зберігаємо
    const death = d.getByRole('textbox', { name: t.form.death, exact: true });
    await d.getByRole('combobox', { name: t.form.how }).last().selectOption(t.form.hows.after);
    await expect(death).toHaveValue('після ');
    await expect(death).toBeFocused();
    await field.focus();
    await expect(death).toHaveValue('');
    await app.save(d);
    await expect(app.person('Іван')).toContainText('1890');
  });
});

test.describe('перевірки', () => {
  const warns: [string, string, Parameters<import('./app').App['fill']>[1], string, string][] = [
    ['смерть раніше за народження', t.add.father, { given: 'Іван', birth: '1950', death: '1940' }, 'Дата смерті раніша за народження.', 'Іван'],
    ['батькові було п’ять років', t.add.father, { given: 'Іван', birth: '1980' }, 'Комусь із батьків на той час було 5 років. Перевірте дати.', 'Іван'],
    ['дитина з майбутнього', t.add.child, { sex: 'Син', given: 'Марко', birth: '2190' }, 'Ця дата ще не настала.', 'Марко'],
    ['сто п’ятдесят років життя', t.add.father, { given: 'Іван', birth: '1900', death: '2050' }, 'Виходить 150 років. Перевірте дати.', 'Іван'],
  ];
  for (const [name, kind, v, text, shown] of warns) {
    test(`E01-REQ-06 — ${name}: форма попереджає й дозволяє зберегти`, async ({ app }) => {
      await app.own();
      await app.open('Оксана');
      const d = await app.add(kind);
      await app.fill(d, v);
      await expect(d.getByRole('status')).toContainText(text);
      await app.save(d);
      await expect(app.person(shown)).toBeVisible();
    });
  }

  test('E01-REQ-06 — дитина, народжена через роки після смерті батька', async ({ app }) => {
    await app.example();
    await app.open('Іван Григорович');
    const d = await app.add(t.add.child);
    await app.fill(d, { sex: 'Син', given: 'Гнат', birth: '1950' });
    await expect(d.getByRole('status')).toContainText('Дитина народилася після смерті когось із батьків. Перевірте дати.');
    await app.save(d);
    await expect(app.person('Гнат Іванович')).toBeVisible();
  });

  test('E01-REQ-06 — схожа людина: перепитуємо перед збереженням, але нову додати можна', async ({ app, page }) => {
    await app.own();
    await app.addTo('Оксана', t.add.sibling, { sex: 'Сестра', given: 'Ганна', surname: 'Левченко', birth: '1980' });
    await app.open('Оксана');
    const d = await app.add(t.add.sibling);
    await app.fill(d, { sex: 'Сестра', given: 'Ганна', surname: 'Левченко', birth: '1981' });
    await expect(d.getByText('Схожа людина вже є в дереві:', { exact: true })).toBeVisible();
    await expect(d.getByRole('status')).toContainText('Левченко Ганна, нар. 1980');
    const question = d.getByRole('group', { name: t.form.again(1), exact: true }), sure = d.getByRole('button', { name: t.form.sure, exact: true });
    // Подвійний дотик до «Зберегти» лише ставить запитання
    await d.getByRole('button', { name: t.form.save, exact: true }).dblclick();
    await expect(question).toBeVisible();
    await expect(sure).toBeVisible();
    await expect(question).toContainText('Сестра');
    await d.getByRole('button', { name: t.form.back, exact: true }).click();
    await expect(question).toHaveCount(0);
    expect(Object.keys((await app.stored((x) => !!x)).tree.persons)).toHaveLength(2);
    // Enter із поля теж питає, а зміна у формі знімає запитання
    await d.getByLabel(t.form.given, { exact: true }).fill('ганна');
    await page.keyboard.press('Enter');
    await expect(question).toBeFocused();
    await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('Ганна');
    await d.getByLabel(t.form.given, { exact: true }).fill('Галина');
    await expect(sure).toHaveCount(0);
    await d.getByLabel(t.form.given, { exact: true }).fill('Ганна');
    await d.getByRole('button', { name: t.form.save, exact: true }).click();
    await page.waitForTimeout(600);
    await sure.click();
    await expect(d).toBeHidden();
    const s = await app.stored((x) => Object.keys(x.tree.persons).length === 3);
    expect(Object.keys(s.tree.persons)).toHaveLength(3);
    await expect(app.person('Ганна')).toHaveCount(2);
  });

  test('E01-REQ-06 — та сама дитина без прізвища й «додати ще»: теж перепитуємо, далі форма чиста', async ({ app, page }) => {
    await app.own();
    await app.addTo('Оксана', t.add.child, { sex: 'Дочка', given: 'Софія', surname: 'Бойко', birth: '2012' });
    await app.open('Оксана');
    const d = await app.add(t.add.child);
    await app.fill(d, { sex: 'Дочка', given: 'Софія' });
    await d.getByRole('button', { name: t.form.saveMore, exact: true }).click();
    await expect(d.getByRole('group', { name: t.form.again(1), exact: true })).toContainText('Бойко Софія, нар. 2012');
    await page.waitForTimeout(600);
    await d.getByRole('button', { name: t.form.sure, exact: true }).click();
    await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('');
    await expect(d.getByRole('button', { name: t.form.save, exact: true })).toBeVisible();
    const s = await app.stored((x) => Object.keys(x.tree.persons).length === 3);
    expect(Object.keys(s.tree.persons)).toHaveLength(3);
  });

  test('E01-REQ-06 — «Це вона» пов’язує наявну людину й не створює двійника', async ({ app }) => {
    await app.own();
    await app.addTo('Оксана', t.add.child, { sex: 'Дочка', given: 'Софія', surname: 'Бойко', birth: '2012' });
    await app.open('Оксана');
    let d = await app.add(t.add.spouse);
    await app.fill(d, { given: 'Олег', surname: 'Бойко' });
    await d.getByRole('checkbox', { name: t.form.adopt('Софія'), exact: true }).uncheck();
    await app.save(d);
    await app.open('Олег');
    d = await app.add(t.add.child);
    await app.fill(d, { sex: 'Дочка', given: 'Софія', surname: 'Бойко', birth: '2012' });
    await d.getByRole('button', { name: 'Це вона', exact: true }).click();
    await expect(d).toBeHidden();
    const s = await app.stored((x) => x.undo.length === 3);
    expect(Object.keys(s.tree.persons), 'людей троє: Оксана, Олег і одна Софія').toHaveLength(3);
    await app.tab(t.panel.family);
    await expect(app.panel.getByRole('button', { name: /Бойко .*Софія/ })).toHaveCount(1);
  });

  test('E01-REQ-07 — людина не стане власним предком: застосунок відмовляє й пояснює', async ({ app }) => {
    await app.own();
    await app.addTo('Оксана', t.add.father, { given: 'Іван', surname: 'Левченко' });
    await app.addTo('Іван', t.add.father, { given: 'Петро', surname: 'Левченко' });
    const before = await app.stored((x) => x.undo.length === 2);
    await app.open('Петро');
    const d = await app.add(t.add.father);
    await app.fill(d, { given: 'Іван', surname: 'Левченко' });
    await d.getByRole('button', { name: 'Це він', exact: true }).click();
    await expect(d.getByRole('status')).toContainText('Так людина стала б власним предком. Перевірте, кого до кого додаєте.');
    await expect(d, 'форма лишається відкритою, введене не губиться').toBeVisible();
    await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('Іван');
    expect((await app.stored()).tree, 'дерево не змінилося').toEqual(before.tree);
  });

  test('E01-REQ-07 — те саме знизу вгору: батько не стане дитиною своєї дочки', async ({ app }) => {
    await app.own();
    await app.addTo('Оксана', t.add.father, { given: 'Іван', surname: 'Левченко' });
    const before = await app.stored((x) => x.undo.length === 1);
    await app.open('Оксана');
    const d = await app.add(t.add.child);
    await app.fill(d, { sex: 'Син', given: 'Іван', surname: 'Левченко' });
    await d.getByRole('button', { name: 'Це він', exact: true }).click();
    await expect(d.getByRole('status')).toContainText('Так людина стала б власним предком.');
    expect((await app.stored()).tree).toEqual(before.tree);
  });
});
