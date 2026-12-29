import { expect, t, test } from './app';

test('E01-REQ-01 — новій людині пропонують «Почати своє дерево» і «Подивитися приклад», а «Продовжити» ще немає', async ({ app, page }) => {
  await app.home();
  await expect(page.getByRole('button', { name: 'Почати своє дерево', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Подивитися приклад/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Продовжити моє дерево/ })).toHaveCount(0);
});

test('E01-REQ-01 — «Почати своє дерево» веде від імені до картки «Ви» з місцями для батька й матері', async ({ app }) => {
  await app.own({ given: 'Оксана', surname: 'Левченко', birth: '1985', sex: 'Жінка' });
  const me = app.person('Оксана');
  await expect(me).toBeVisible();
  await expect(me).toContainText('Ви');
  await expect(me).toContainText('Левченко');
  await expect(me).toContainText('1985');
  await expect(app.tree.getByRole('button', { name: t.tree.yours.father, exact: true })).toBeVisible();
  await expect(app.tree.getByRole('button', { name: t.tree.yours.mother, exact: true })).toBeVisible();
});

test('E01-REQ-01 — без імені дерево не створюється, а форма пояснює чому', async ({ app, page }) => {
  await app.home();
  await page.getByRole('button', { name: t.start.own, exact: true }).click();
  const d = app.dialog(t.start.who);
  await d.getByRole('button', { name: t.start.go, exact: true }).click();
  await expect(d.getByRole('status')).toContainText('Напишіть ім’я або прізвище');
  await page.reload();
  await expect(d).toBeVisible();
  await expect(page.getByRole('button', { name: /^Продовжити моє дерево/ })).toHaveCount(0);
});

test('E01-REQ-01 — після перезавантаження своє дерево на місці, а початок пропонує «Продовжити моє дерево»', async ({ app, page }) => {
  await app.own();
  await app.stored();
  await page.reload();
  await expect(app.person('Оксана')).toBeVisible();

  await app.home();
  const cont = page.getByRole('button', { name: /^Продовжити моє дерево/ });
  await expect(cont).toBeVisible();
  await expect(page.getByRole('button', { name: 'Почати своє дерево', exact: true })).toHaveCount(0);
  await page.reload();
  await cont.click();
  await expect(app.person('Оксана')).toBeVisible();
});

test('E01-REQ-01 — приклад і своє дерево окремі: приклад не чіпає мого, а з нього є дорога назад', async ({ app, page }) => {
  await app.own();
  await app.stored();
  await app.example();
  await expect(app.person('Олена Андріївна')).toBeVisible();
  await expect(app.person('Оксана')).toHaveCount(0);
  await page.getByRole('button', { name: 'Продовжити моє дерево', exact: true }).click();
  await expect(app.person('Оксана')).toBeVisible();
  await expect(app.person('Олена Андріївна')).toHaveCount(0);
});

test('E01-REQ-01 — з прикладу можна «Почати своє»', async ({ app, page }) => {
  await app.example();
  await page.getByRole('button', { name: 'Почати своє', exact: true }).click();
  const d = app.dialog(t.start.who);
  await d.getByLabel(t.form.given, { exact: true }).fill('Петро');
  await d.getByRole('button', { name: t.start.go, exact: true }).click();
  await expect(app.person('Петро')).toBeVisible();
});
