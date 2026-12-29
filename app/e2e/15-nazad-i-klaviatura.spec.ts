import { DESK, PHONE, expect, t, test, type App, type Locator, type Page } from './app';

// «Назад» описано в EXPERIENCE.md, а в реєстрі ризиків це V-3 і V-14. Клавіатура — «Accessibility floor», тобто E01-REQ-14.
const back = (page: Page) => page.goBack();
const section = (app: App, name: string) => app.page.getByRole('navigation', { name: t.nav.label }).getByRole('button', { name: new RegExp(`^${name}\\d*$`) }).click();
const onTree = async (app: App) => { await expect(app.page).toHaveURL(/#\/t\/(own|example)\/tree$/); await expect(app.panel).toBeHidden(); await expect(app.page.getByRole('dialog')).toHaveCount(0); await app.ready(); };

for (const [where, size] of [['1300 px', DESK], ['390 px', PHONE]] as const) test.describe(where, () => {
  test.use({ viewport: size });

  test(`V-3 — «Назад» закриває панель і лишає дерево (${where})`, async ({ app, page }) => {
    await app.example();
    await app.open('Андрій Петрович');
    await back(page);
    await onTree(app);
    await expect(app.person('Андрій Петрович')).toBeVisible();
  });

  test(`V-3 — «Назад» закриває по одному: форма, потім панель (${where})`, async ({ app, page }) => {
    await app.example();
    await app.open('Андрій Петрович');
    const d = await app.add(t.add.child);
    await back(page);
    await expect(d).toHaveCount(0);
    await expect(app.panelOf('Гончаренко Андрій Петрович')).toBeVisible();
    await back(page);
    await onTree(app);
  });

  test(`V-3 — після збереження форми «Назад» веде до дерева, а не до форми чи за межі застосунку (${where})`, async ({ app, page }) => {
    await app.own();
    await app.addTo('Оксана', t.add.father, { given: 'Іван' });
    await expect(app.panelOf('Левченко Оксана')).toBeVisible();
    await back(page);
    await onTree(app);
    await expect(app.person('Іван')).toBeVisible();
    // Далі — попередній розділ, тобто початок, і дерево там чекає
    await back(page);
    await expect(page.getByRole('button', { name: /^Продовжити моє дерево/ })).toBeVisible();
    await page.goForward();
    await expect(app.person('Іван')).toBeVisible();
  });

  test(`V-3 — після форми, відкритої з порожнього місця, адреса знову веде на дерево (${where})`, async ({ app, page }) => {
    await app.own();
    await app.tree.getByRole('button', { name: t.tree.yours.mother, exact: true }).click();
    const d = app.dialog(t.form.yours.mother);
    await app.fill(d, { given: 'Марія' });
    await app.save(d);
    await onTree(app);
    await page.reload();
    await expect(app.person('Марія')).toBeVisible();
  });
});

test('V-3 — «Назад» повертає до попередньої людини, а хрестик закриває панель одразу', async ({ app, page }) => {
  await app.example();
  await app.open('Андрій Петрович');
  await app.tab(t.panel.family);
  await app.panel.getByRole('button', { name: /Гончаренко Петро Іванович/ }).click();
  await expect(app.panelOf('Гончаренко Петро Іванович')).toBeVisible();
  await back(page);
  await expect(app.panelOf('Гончаренко Андрій Петрович')).toBeVisible();
  await page.goForward();
  await expect(app.panelOf('Гончаренко Петро Іванович')).toBeVisible();
  await app.panel.getByRole('button', { name: t.panel.close, exact: true }).click();
  await onTree(app);
});

test('V-3 — переглядач із «Матеріалів»: «Назад» повертає до списку, а з людини в ньому — до переглядача', async ({ app, page }) => {
  await app.example();
  await section(app, t.nav.materials);
  await page.getByRole('button', { name: /Весілля Петра й Ганни/ }).click();
  const look = app.dialog('Весілля Петра й Ганни');
  await expect(look).toBeVisible();
  await look.getByRole('button', { name: /Гончаренко Петро Іванович/ }).click();
  await expect(app.panelOf('Гончаренко Петро Іванович')).toBeVisible();
  await back(page);
  await expect(look).toBeVisible();
  await back(page);
  await expect(look).toHaveCount(0);
  await expect(page).toHaveURL(/#\/t\/example\/materials$/);
});

test('V-3 — переглядач із панелі людини: «Назад» повертає до цієї людини', async ({ app, page }) => {
  await app.example();
  await app.open('Петро Іванович');
  await app.tab(t.panel.materials);
  await app.panel.getByRole('button', { name: /Свідоцтво про народження Петра/ }).click();
  await expect(app.dialog('Свідоцтво про народження Петра')).toBeVisible();
  await back(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(app.panelOf('Гончаренко Петро Іванович')).toBeVisible();
  await back(page);
  await onTree(app);
});

test('V-3 — після видалення людини «Назад» не показує її знову й не виводить із застосунку', async ({ app, page }) => {
  await app.example();
  await app.open('Семен');
  await app.panel.getByRole('button', { name: t.panel.remove, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: t.remove.yes, exact: true }).click();
  await expect(app.person('Семен')).toHaveCount(0);
  await onTree(app);
  await back(page);
  await expect(app.panel).toBeHidden();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(page.url()).toContain('#/');
  await page.goForward();
  await app.ready();
  await expect(app.person('Семен')).toHaveCount(0);
});

test('V-3 — діалоги «Ще» й «Хто ви?» теж закриваються кнопкою «Назад»', async ({ app, page }) => {
  await app.home();
  await page.getByRole('button', { name: t.start.own, exact: true }).click();
  await expect(app.dialog(t.start.who)).toBeVisible();
  await back(page);
  await expect(app.dialog(t.start.who)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: t.start.title, exact: true })).toBeVisible();
  await app.example();
  await page.getByRole('button', { name: t.menu.open, exact: true }).click();
  await expect(app.dialog(t.menu.title)).toBeVisible();
  await back(page);
  await onTree(app);
});

test('V-3 — посилання просто на людину: хрестик веде до дерева, а не з сайту', async ({ app, page }) => {
  await page.goto('/#/t/example/tree?p=ivan');
  await expect(app.panelOf('Гончаренко Іван Григорович')).toBeVisible();
  await app.panel.getByRole('button', { name: t.panel.close, exact: true }).click();
  await onTree(app);
});

test('V-14 — «Назад» із наполовину заповненої форми зберігає чернетку', async ({ app, page }) => {
  await app.example();
  await app.open('Андрій Петрович');
  let d = await app.add(t.add.child);
  await app.fill(d, { sex: 'Син', given: 'Гнат', birth: '1999' });
  await back(page);
  await expect(d).toHaveCount(0);
  d = await app.add(t.add.child);
  await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('Гнат');
  await expect(app.radio(d, 'Син')).toBeChecked();
  await expect(d.getByRole('textbox', { name: new RegExp(`^${t.form.birth}`) })).toHaveValue('1999');
});

test('V-14 — чернетка переживає перезавантаження сторінки, а після збереження форма знову порожня', async ({ app, page }) => {
  await app.example();
  await app.open('Андрій Петрович');
  let d = await app.add(t.add.child);
  await app.fill(d, { sex: 'Син', given: 'Гнат', surname: 'Гай', birth: 'весна 1999' });
  await page.reload();
  d = page.getByRole('dialog');
  if (!(await d.isVisible())) { if (!(await app.panel.isVisible())) await app.open('Андрій Петрович'); d = await app.add(t.add.child); }
  await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('Гнат');
  await expect(d.getByRole('textbox', { name: t.form.surname, exact: true })).toHaveValue('Гай');
  await expect(app.radio(d, 'Син')).toBeChecked();
  await expect(d.getByRole('textbox', { name: new RegExp(`^${t.form.birth}`) })).toHaveValue('весна 1999');
  await app.save(d);
  await expect(app.person('Гнат Андрійович')).toBeVisible();
  d = await app.add(t.add.child);
  await expect(d.getByLabel(t.form.given, { exact: true })).toHaveValue('');
});

test('V-14 — чернетка однієї людини не потрапляє у форму іншої', async ({ app, page }) => {
  await app.example();
  await app.open('Андрій Петрович');
  await app.fill(await app.add(t.add.child), { given: 'Гнат' });
  await back(page);
  await app.open('Ірина Василівна');
  await expect((await app.add(t.add.child)).getByLabel(t.form.given, { exact: true })).toHaveValue('');
});

test('V-14 — у повернутій чернетці вибір статі не замінює прізвища, яке людина написала сама', async ({ app, page }) => {
  await app.example();
  await app.open('Андрій Петрович');
  await app.fill(await app.add(t.add.child), { given: 'Гнат', surname: 'Гай' });
  await back(page);
  const d = await app.add(t.add.child);
  await expect(d.getByRole('textbox', { name: t.form.surname, exact: true })).toHaveValue('Гай');
  await app.choose(d, 'Син');
  await expect(d.getByRole('textbox', { name: t.form.surname, exact: true })).toHaveValue('Гай');
});

test('V-14 — давня чернетка змін не повертає старої дати поверх прийнятої знахідки', async ({ app, page }) => {
  await app.example();
  await app.open('Іван Григорович');
  const edit = app.dialog(t.form.titles.edit);
  await app.panel.getByRole('button', { name: t.panel.edit, exact: true }).click();
  await edit.getByLabel(t.form.given, { exact: true }).fill('Іван-Григорій');
  await edit.getByRole('button', { name: t.form.close, exact: true }).click();
  await section(app, t.nav.finds);
  const birth = page.locator('li.fact').first();
  await birth.getByRole('button', { name: t.finds.yes, exact: true }).click();
  await birth.getByRole('button', { name: /^Із запису: 24\.09\.1908/ }).click();
  await section(app, t.nav.tree);
  await app.open('Іван Григорович');
  await expect(app.panel).toContainText('24.09.1908');
  await app.panel.getByRole('button', { name: t.panel.edit, exact: true }).click();
  await app.save(edit);
  await app.still();
  await expect(app.panel).toContainText('24.09.1908');
});

test('V-14 — «Хто ви?» теж пам’ятає написане після «Назад»', async ({ app, page }) => {
  await app.home();
  await page.getByRole('button', { name: t.start.own, exact: true }).click();
  await app.dialog(t.start.who).getByLabel(t.form.given, { exact: true }).fill('Оксана');
  await back(page);
  await page.getByRole('button', { name: t.start.own, exact: true }).click();
  await expect(app.dialog(t.start.who).getByLabel(t.form.given, { exact: true })).toHaveValue('Оксана');
});

// ---------- клавіатура ----------
/** Tab, доки вибір не дійде до потрібного. Повертає, скільки разів натиснуто. */
async function tabTo(page: Page, to: Locator, max = 40): Promise<number> {
  for (let i = 1; i <= max; i++) { await page.keyboard.press('Tab'); if (await to.evaluateAll((l) => l.includes(document.activeElement as never))) return i; }
  throw new Error(`За ${max} натискань Tab вибір не дійшов до потрібного місця`);
}
const focused = (page: Page) => page.evaluate(() => { const e = document.activeElement; return !e || e === document.body ? 'нічого' : `${e.tagName.toLowerCase()} «${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 60)}»`; });

// Стрілки у вигляді «Родина» — у 20-rodyna-vshyr
test.describe('клавіатура', () => {
  test.use({ viewport: DESK, first: 'ancestors' });

  test('E01-REQ-14 — Tab доводить до картки, Enter відкриває людину, Esc закриває, вибір лишається на картці', async ({ app, page }) => {
    await app.example();
    const me = app.person('Олена Андріївна'), father = app.person('Андрій Петрович');
    await tabTo(page, me);
    await page.keyboard.press('ArrowRight');
    await expect(father).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(app.person('Ірина Василівна')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await expect(app.panelOf('Гончаренко Андрій Петрович')).toBeVisible();
    await page.keyboard.press('Escape');
    await onTree(app);
    await expect(father).toBeFocused();
  });

  test('E01-REQ-14 — Tab заходить у дерево один раз: далі стрілки, а наступні Tab виводять із нього', async ({ app, page }) => {
    await app.example();
    await tabTo(page, app.person('Олена Андріївна'));
    let inside = 0;
    while (inside < 40 && (await page.evaluate(() => !!document.activeElement?.closest('ul[aria-label]')))) { inside++; await page.keyboard.press('Tab'); }
    expect(inside, 'лише кнопки однієї картки, а не всіх п’ятнадцяти').toBeLessThanOrEqual(5);
  });

  test('E01-REQ-14 — Esc, коли вибір уже в панелі: вибір повертається на картку, з якої її відкрили', async ({ app, page }) => {
    await app.example();
    await app.person('Андрій Петрович').focus();
    await page.keyboard.press('Enter');
    await expect(app.panel).toBeVisible();
    await tabTo(page, app.panel.getByRole('button', { name: t.panel.add, exact: true }), 60);
    await page.keyboard.press('Escape');
    await onTree(app);
    await expect.poll(() => focused(page)).toContain('Андрій Петрович');
  });

  test('E01-REQ-14 — хрестик панелі з клавіатури теж повертає вибір на картку', async ({ app, page }) => {
    await app.example();
    await app.person('Андрій Петрович').focus();
    await page.keyboard.press('Enter');
    await app.panel.getByRole('button', { name: t.panel.close, exact: true }).focus();
    await page.keyboard.press('Enter');
    await onTree(app);
    await expect.poll(() => focused(page)).toContain('Андрій Петрович');
  });

  test('E01-REQ-14 — форма відкривається з вибором у полі «Ім’я», тож можна одразу писати', async ({ app, page }) => {
    await app.own();
    await app.tree.getByRole('button', { name: t.tree.yours.father, exact: true }).focus();
    await page.keyboard.press('Enter');
    const d = app.dialog(t.form.yours.father);
    await expect(d).toBeVisible();
    await expect(d.getByLabel(t.form.given, { exact: true })).toBeFocused();
  });

  test('E01-REQ-14 — Esc закриває форму, відкриту з дерева, і вибір повертається на ту саму кнопку', async ({ app, page }) => {
    await app.own();
    const ghost = app.tree.getByRole('button', { name: t.tree.yours.father, exact: true });
    await ghost.focus();
    await page.keyboard.press('Enter');
    await expect(app.dialog(t.form.yours.father)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(app.dialog(t.form.yours.father)).toHaveCount(0);
    await expect(ghost).toBeFocused();
  });

  test('E01-REQ-14 — форма, відкрита з панелі: після Esc вибір лишається в панелі, а не губиться', async ({ app, page }) => {
    await app.own();
    await app.person('Оксана').focus();
    await page.keyboard.press('Enter');
    await app.panel.getByRole('button', { name: t.panel.add, exact: true }).focus();
    await page.keyboard.press('Enter');
    await app.panel.getByRole('button', { name: t.add.child, exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(app.dialog(t.form.yours.child)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(app.dialog(t.form.yours.child)).toHaveCount(0);
    await expect(app.panel, 'Esc закрив лише форму').toBeVisible();
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.panel')), { message: 'вибір загубився' }).toBe(true);
  });

  test('E01-REQ-14 — після збереження форми, відкритої з порожнього місця, вибір лишається в дереві', async ({ app, page }) => {
    await app.own();
    await app.tree.getByRole('button', { name: t.tree.yours.father, exact: true }).focus();
    await page.keyboard.press('Enter');
    await app.dialog(t.form.yours.father).getByLabel(t.form.given, { exact: true }).fill('Іван');
    await page.keyboard.press('Enter');
    await expect(app.person('Іван')).toBeVisible();
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('ul[aria-label]')), { message: 'вибір загубився' }).toBe(true);
  });

  test('E01-REQ-14 — весь шлях лише з клавіатури: додати батька, повернути як було', async ({ app, page }) => {
    await app.own();
    await tabTo(page, app.tree.getByRole('button', { name: t.tree.yours.father, exact: true }));
    await page.keyboard.press('Enter');
    const d = app.dialog(t.form.yours.father);
    await expect(d).toBeVisible();
    if (!(await d.getByLabel(t.form.given, { exact: true }).evaluate((e) => e === document.activeElement))) await tabTo(page, d.getByLabel(t.form.given, { exact: true }));
    await page.keyboard.type('Іван');
    await page.keyboard.press('Enter');
    await expect(d).toHaveCount(0);
    await expect(app.person('Іван')).toBeVisible();
    await tabTo(page, page.getByRole('banner').getByRole('button', { name: t.tree.undo, exact: true }), 60);
    await page.keyboard.press('Enter');
    await expect(app.person('Іван')).toHaveCount(0);
  });

  test('E01-REQ-14 — вкладки панелі перемикаються стрілками', async ({ app, page }) => {
    await app.example();
    await app.open('Петро Іванович');
    await app.panel.getByRole('tab', { name: t.panel.about, exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    const family = app.panel.getByRole('tab', { name: /^Родина/ });
    await expect(family).toBeFocused();
    await expect(family).toHaveAttribute('aria-selected', 'true');
  });
});
