import { DESK, expect, PHONE, surname, t, test } from './app';

for (const [where, viewport] of [['1300 px', DESK], ['390 px', PHONE]] as const) test.describe(`імена з малої літери, ${where}`, () => {
  test.use({ viewport });
  test(`вийшли з поля — ім’я вже з великої (${where})`, async ({ app, page }) => {
    await app.own();
    await app.open('Оксана');
    const d = await app.add(t.add.mother);
    await app.fill(d, { given: 'анна-марія', patronymic: 'лук’янівна', surname: 'левченко', maiden: 'гук' });
    await page.keyboard.press('Tab');
    await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('Анна-Марія');
    await expect(d.getByLabel(t.form.patronymic, { exact: true })).toHaveValue('Лук’янівна');
    await expect(surname(d)).toHaveValue('Левченко');
    await expect(d.getByLabel(t.form.maidenF, { exact: true })).toHaveValue('Гук');
    // Хто вписав велику сам, той знає краще
    await surname(d).fill('де Вітте');
    await page.keyboard.press('Tab');
    await expect(surname(d)).toHaveValue('де Вітте');
  });
  test(`збереження просто з поля: у дереві велика літера, чернетка не вертається (${where})`, async ({ app, page }) => {
    await app.own();
    await app.open('Оксана');
    let d = await app.add(t.add.child);
    await app.fill(d, { sex: 'Дочка', surname: 'бойко', given: 'софія' });
    await page.keyboard.press('Enter');
    await expect(d).toBeHidden();
    await expect(app.person('Софія').first()).toBeVisible();
    d = await app.add(t.add.child);
    await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('');
    // На iPhone кнопка не забирає фокус із поля: форма для наступної дитини має бути чиста
    await app.fill(d, { sex: 'Син', surname: 'бойко', given: 'марко' });
    await d.getByRole('button', { name: t.form.saveMore, exact: true }).evaluate((b: HTMLElement) => b.click());
    await expect(d.getByText(/Марко/)).toBeVisible();
    await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('');
    await d.getByLabel(t.form.given, { exact: true }).fill('ніна');
    await page.keyboard.press('Tab');
    await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('Ніна');
  });
});

test('перша людина в дереві: ім’я з великої літери', async ({ app, page }) => {
  await app.home();
  await page.getByRole('button', { name: t.start.own, exact: true }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel(t.form.surname, { exact: true }).fill('левченко');
  await d.getByLabel(t.form.given, { exact: true }).fill('оксана');
  await page.keyboard.press('Enter');
  await app.ready();
  await expect(app.person('Оксана').first()).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('draft:start'))).toBeNull();
});
