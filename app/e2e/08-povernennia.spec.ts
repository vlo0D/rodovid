import { expect, t, test, type App } from './app';

const undo = (app: App) => app.page.getByRole('banner').getByRole('button', { name: t.tree.undo, exact: true });
const redo = (app: App) => app.page.getByRole('banner').getByRole('button', { name: t.tree.redo, exact: true });
const undoToast = (app: App) => app.toast.getByRole('button', { name: t.tree.undo, exact: true });

test('E01-REQ-08 — додане повертається з повідомлення, а «Повторити» додає назад', async ({ app }) => {
  await app.own();
  await app.addTo('Оксана', t.add.sibling, { sex: 'Сестра', given: 'Ганна' });
  await undoToast(app).click();
  await expect(app.person('Ганна')).toHaveCount(0);
  await expect(undo(app), 'повертати більше нічого').toBeDisabled();
  await redo(app).click();
  await expect(app.person('Ганна')).toBeVisible();
  await expect(redo(app)).toBeDisabled();
});

test('E01-REQ-08 — повторне натискання повертає попередню зміну, по одній', async ({ app }) => {
  await app.own();
  await app.addTo('Оксана', t.add.father, { given: 'Іван' });
  await app.addTo('Оксана', t.add.mother, { given: 'Марія' });
  await undo(app).click();
  await expect(app.person('Марія')).toHaveCount(0);
  await expect(app.person('Іван')).toBeVisible();
  await undo(app).click();
  await expect(app.person('Іван')).toHaveCount(0);
  await redo(app).click();
  await expect(app.person('Іван')).toBeVisible();
  await expect(app.person('Марія')).toHaveCount(0);
});

test('E01-REQ-08 — видалена людина повертається з усіма фактами й зв’язками', async ({ app }) => {
  await app.example();
  await app.open('Ірина Василівна');
  await app.panel.getByRole('button', { name: t.panel.remove, exact: true }).click();
  const d = app.dialog('Видалити: Ірина Василівна?');
  await expect(d, 'спершу кажемо, що зникне, а що лишиться').toContainText(t.remove.gone);
  await expect(d).toContainText(t.remove.keeps);
  await d.getByRole('button', { name: t.remove.yes, exact: true }).click();
  await expect(app.person('Ірина Василівна')).toHaveCount(0);
  const gone = await app.stored((s) => s.undo.length === 1, 'example');
  await undoToast(app).click();
  await expect(app.person('Ірина Василівна')).toContainText('1966');
  const back = await app.stored((s) => s.undo.length === 0 && s.redo.length === 1, 'example');
  // Ірина між поколіннями, тож лишається порожнє місце без жодного факту
  expect(Object.values(gone.tree.claims).filter((c) => c.subject === 'iryna')).toHaveLength(0);
  expect(back.tree.persons.iryna).toBeDefined();
  expect(Object.values(back.tree.links).filter((l) => l.child === 'iryna' || l.parent === 'iryna')).toHaveLength(4);
  await expect(app.person('Василь Якович'), 'її батьки знову на схемі').toBeVisible();
});

test('E01-REQ-08 — зміна імені повертається', async ({ app }) => {
  await app.own();
  await app.open('Оксана');
  await app.panel.getByRole('button', { name: t.panel.edit, exact: true }).click();
  const d = app.dialog(t.form.titles.edit);
  await app.fill(d, { given: 'Ксенія' });
  await app.save(d);
  await expect(app.person('Ксенія')).toBeVisible();
  await undoToast(app).click();
  await expect(app.person('Оксана')).toBeVisible();
});

test('E01-REQ-08 — «Скасувати» працює й після перезавантаження сторінки', async ({ app, page }) => {
  await app.own();
  await app.addTo('Оксана', t.add.father, { given: 'Іван', birth: '1955' });
  await app.addTo('Оксана', t.add.sibling, { sex: 'Сестра', given: 'Ганна' });
  await app.stored((s) => s.undo.length === 2);
  await page.reload();
  await expect(app.person('Іван')).toBeVisible();
  await undo(app).click();
  await expect(app.cardOf('Оксана').getByRole('button', { name: '1 сестра: Левченко Оксана', exact: true })).toHaveCount(0);
  await undo(app).click();
  await expect(app.person('Іван')).toHaveCount(0);
  await expect(app.toast).not.toContainText(t.done.conflict);

  await app.stored((s) => s.redo.length === 2);
  await page.reload();
  await redo(app).click();
  await expect(app.person('Іван')).toContainText('1955');
  await redo(app).click();
  await expect(app.cardOf('Оксана').getByRole('button', { name: '1 сестра: Левченко Оксана', exact: true })).toBeVisible();
});

test('E01-REQ-08 — видалення повертається після перезавантаження сторінки', async ({ app, page }) => {
  await app.example();
  await app.open('Семен');
  await app.panel.getByRole('button', { name: t.panel.remove, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: t.remove.yes, exact: true }).click();
  await expect(app.person('Семен')).toHaveCount(0);
  await app.stored((s) => s.undo.length === 1, 'example');
  await page.reload();
  await expect(app.person('Ганна Семенівна')).toBeVisible();
  await expect(app.person('Семен')).toHaveCount(0);
  await undo(app).click();
  await expect(app.person('Семен')).toContainText(/бл\. 1908.*1950-ті/);
});

test('E01-REQ-08 — «Зберегти» без змін не обіцяє повернення, яке скасувало б іншу дію', async ({ app }) => {
  await app.own();
  await app.addTo('Оксана', t.add.sibling, { sex: 'Сестра', given: 'Ганна' });
  await app.panel.getByRole('button', { name: t.panel.edit, exact: true }).click();
  const d = app.dialog(t.form.titles.edit);
  await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('Оксана');
  await app.save(d);
  // Нічого не змінили, тож кнопка в повідомленні або відсутня, або не чіпає доданої раніше сестри
  if (await undoToast(app).isVisible()) await undoToast(app).click();
  await expect(app.person('Ганна')).toBeVisible();
});

test('E01-REQ-08 — у повідомленні про повернення ім’я написане з великої літери', async ({ app }) => {
  await app.own();
  await app.addTo('Оксана', t.add.sibling, { sex: 'Сестра', given: 'Ганна' });
  await undoToast(app).click();
  await expect(app.toast).toContainText('Скасовано');
  await expect(app.toast).toContainText('Ганна');
});

test('E01-REQ-08 — кожне рішення щодо знахідок можна повернути, не виходячи зі «Знахідок»', async ({ app, page }) => {
  await app.example();
  await page.getByRole('navigation', { name: t.nav.label }).getByRole('button', { name: /^Знахідки/ }).click();
  const facts = page.getByRole('main').locator('li.fact');
  await facts.nth(1).getByRole('button', { name: t.finds.yes, exact: true }).click();
  await expect(facts.nth(1)).toContainText(t.finds.yesDone);
  await facts.nth(2).getByRole('button', { name: t.finds.no, exact: true }).click();
  await expect(facts.nth(2)).toContainText(t.finds.noDone);

  const back = undo(app);
  await back.click();
  await expect(facts.nth(2).getByRole('button', { name: t.finds.yes, exact: true })).toBeVisible();
  await facts.nth(1).getByRole('button', { name: t.panel.rethink, exact: true }).click();
  await expect(facts.nth(1).getByRole('button', { name: t.finds.yes, exact: true })).toBeVisible();
});

test('E01-REQ-08 — видалений дід лишає на своєму місці «Ім’я невідоме», тож прадіди нікуди не зникають, і його можна повернути', async ({ app, page }) => {
  await app.example();
  await app.open('Петро Іванович');
  await app.panel.getByRole('button', { name: t.panel.remove, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: t.remove.yes, exact: true }).click();
  await expect(app.person('Петро Іванович')).toHaveCount(0);
  await expect(app.person(t.noName)).toBeVisible();
  await expect(app.person('Іван Григорович')).toBeVisible();
  await expect(app.person('Параска Лук’янівна')).toBeVisible();
  await undoToast(app).click();
  await expect(app.person('Петро Іванович')).toBeVisible();
  await expect(app.person(t.noName)).toHaveCount(0);
});
