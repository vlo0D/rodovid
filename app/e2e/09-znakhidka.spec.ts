import { expect, t, test, type App, type Locator } from './app';

const finds = async (app: App) => { await app.page.getByRole('navigation', { name: t.nav.label }).getByRole('button', { name: /^Знахідки/ }).click(); await expect(app.page.locator('li.fact')).toHaveCount(3); };
/** Факт за словами запису. */
const fact = (app: App, quote: string): Locator => app.page.getByRole('main').getByRole('listitem').filter({ hasText: quote });
const BIRTH = 'Сентября 24, с. Тихая Криница', NAME = 'Іоаннъ … Крестьянинъ Григорій Ганчаренко', MOTRIA = 'законная жена его Матрона Даниловна';
const yes = (l: Locator) => l.getByRole('button', { name: 'Прийняти', exact: true }).click();
const showIvan = async (app: App) => { await app.page.getByRole('navigation', { name: t.nav.label }).getByRole('button', { name: 'Дерево', exact: true }).click(); return app.open('Іван Григорович'); };

test('E01-REQ-09 — біля факту видно слова запису, що вони означають і про кого вони', async ({ app }) => {
  await app.example();
  await finds(app);
  const f = fact(app, BIRTH);
  await expect(f).toContainText('Народження: 24.09.1908 за старим календарем, Тиха Криниця');
  await expect(f.getByRole('button', { name: 'Гончаренко Іван Григорович', exact: true })).toBeVisible();
  await expect(fact(app, MOTRIA).getByText(t.finds.unsure, { exact: true })).toBeVisible();
  await expect(app.page.getByRole('button', { name: /Прийняти все/ }), '«Прийняти все» немає').toHaveCount(0);
});

test('E01-REQ-09 — інша дата: застосунок питає, котра головна; «із запису» стає головною, а стара лишається іншою версією', async ({ app }) => {
  await app.example();
  await finds(app);
  const f = fact(app, BIRTH);
  await yes(f);
  const ask = f.getByRole('group', { name: 'У дереві вже є інша дата. Яка головна?', exact: true });
  await expect(ask).toBeVisible();
  await expect(ask.getByRole('button')).toHaveCount(3);
  await ask.getByRole('button', { name: /^Із запису: 24\.09\.1908/ }).click();
  await expect(f).toContainText('Прийнято');

  const p = await showIvan(app);
  await expect(app.person('Іван Григорович')).toContainText('1908 – 1943');
  await expect(p).toContainText('24.09.1908 за старим календарем, Тиха Криниця');
  await expect(p).toContainText('Інша версія: бл. 1910');
  await expect(app.person('Іван Григорович').locator('.when [aria-label="підтверджено"]'), 'на картці з’явилася галочка «підтверджено»').toBeVisible();
  // Скан за одне натискання, у ньому — цитата з запису
  await p.getByRole('button', { name: 'Запис про народження Івана', exact: true }).first().click();
  const look = app.dialog('Запис про народження Івана');
  await expect(look.locator('svg').first()).toBeVisible();
  await expect(look.getByRole('listitem').filter({ hasText: 'Народження: 24.09.1908' })).toContainText(BIRTH);
});

test('E01-REQ-09 — «та, що була» лишає стару дату головною, а дату з запису зберігає поруч із документом', async ({ app }) => {
  await app.example();
  await finds(app);
  const f = fact(app, BIRTH);
  await yes(f);
  await f.getByRole('button', { name: /^Та, що була: бл\. 1910/ }).click();
  await expect(f).toContainText('Прийнято');
  const p = await showIvan(app);
  await expect(app.person('Іван Григорович')).toContainText('бл. 1910 – 1943');
  await expect(p).toContainText('Інша версія: 24.09.1908 за старим календарем');
  // І вибір можна змінити згодом
  await p.getByRole('button', { name: 'Зробити головною', exact: true }).click();
  await expect(app.person('Іван Григорович')).toContainText('1908 – 1943');
  await expect(p).toContainText('Інша версія: бл. 1910');
});

test('E01-REQ-09 — «Не знаю, лишити обидві» зберігає обидві дати', async ({ app }) => {
  await app.example();
  await finds(app);
  const f = fact(app, BIRTH);
  await yes(f);
  await f.getByRole('button', { name: 'Не знаю, лишити обидві', exact: true }).click();
  await expect(f).toContainText('Прийнято');
  const s = await app.stored((x) => x.undo.length === 1, 'example');
  const births = Object.values(s.tree.claims).filter((c) => c.subject === 'ivan' && c.kind === 'birth');
  expect(births.map((c) => c.date?.text).sort()).toEqual(['24.09.1908', 'бл. 1910']);
  expect(births.filter((c) => c.preferred)).toHaveLength(1);
});

test('E01-REQ-09 — «Відхилити» нічого не дописує людині', async ({ app }) => {
  await app.example();
  await finds(app);
  const before = await app.stored(() => true, 'example').catch(() => null);
  const f = fact(app, BIRTH);
  await f.getByRole('button', { name: 'Відхилити', exact: true }).click();
  await expect(f).toContainText('Відхилено');
  const s = await app.stored((x) => x.undo.length === 1, 'example');
  expect(Object.values(s.tree.claims).filter((c) => c.subject === 'ivan' && c.kind === 'birth')).toHaveLength(1);
  if (before) expect(s.tree.citations).toEqual(before.tree.citations);
  await showIvan(app);
  await expect(app.person('Іван Григорович')).toContainText('бл. 1910 – 1943');
});

test('E01-REQ-09 — ім’я в записі приймається без запитання й стоїть у панелі так, як написав писар', async ({ app }) => {
  await app.example();
  await finds(app);
  const f = fact(app, NAME);
  await yes(f);
  await expect(f).toContainText('Прийнято');
  const p = await showIvan(app);
  await expect(p.getByText(t.panel.also, { exact: true })).toBeVisible();
  await expect(p).toContainText('Ганчаренко Іоаннъ');
  await expect(app.person('Іван Григорович'), 'ім’я на картці лишилося вашим').toContainText('Гончаренко');
});

test('E01-REQ-09 — число біля «Знахідки» зникає, коли все вирішено, а рішення повертається', async ({ app, page }) => {
  await app.example();
  const nav = page.getByRole('navigation', { name: t.nav.label });
  await expect(nav.getByRole('button', { name: 'Знахідки1', exact: true })).toBeVisible();
  await finds(app);
  for (const q of [BIRTH, NAME, MOTRIA]) await fact(app, q).getByRole('button', { name: 'Відхилити', exact: true }).click();
  await expect(page.getByRole('main').getByRole('button', { name: t.tree.showHere, exact: true })).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Знахідки', exact: true })).toBeVisible();
  await app.toast.getByRole('button', { name: t.tree.undo, exact: true }).click();
  await expect(nav.getByRole('button', { name: 'Знахідки1', exact: true })).toBeVisible();
  await expect(fact(app, MOTRIA).getByRole('button', { name: 'Прийняти', exact: true })).toBeVisible();
});

test('E01-REQ-09 — після прийняття збереження форми без змін не переписує дату з запису', async ({ app }) => {
  await app.example();
  await finds(app);
  const f = fact(app, BIRTH);
  await yes(f);
  await f.getByRole('button', { name: /^Із запису: 24\.09\.1908/ }).click();
  const p = await showIvan(app);
  await expect(p).toContainText('24.09.1908 за старим календарем');
  const before = await app.stored((x) => x.undo.length === 1, 'example');
  await p.getByRole('button', { name: t.panel.edit, exact: true }).click();
  await app.save(app.dialog(t.form.titles.edit));
  await app.still();
  await expect(p).toContainText('24.09.1908 за старим календарем, Тиха Криниця');
  expect(Object.keys((await app.stored(() => true, 'example')).tree.claims).length, 'зайвих версій не з’явилося').toBe(Object.keys(before.tree.claims).length);
});

const rethink = (l: Locator) => l.getByRole('button', { name: t.panel.rethink, exact: true }).click();
const waiting = async (l: Locator) => { await expect(l.getByRole('button', { name: t.finds.yes, exact: true })).toBeVisible(); await expect(l.getByRole('button', { name: t.finds.no, exact: true })).toBeVisible(); };

test('E01-REQ-09 — «Змінити рішення»: прийнято дату, вирішено щось інше, перше рішення скасовано — стара дата знову на місці', async ({ app, page }) => {
  await app.example();
  await finds(app);
  await yes(fact(app, BIRTH));
  await fact(app, BIRTH).getByRole('button', { name: /^Із запису: 24\.09\.1908/ }).click();
  await yes(fact(app, NAME));
  await fact(app, MOTRIA).getByRole('button', { name: t.finds.no, exact: true }).click();
  await expect(page.getByRole('main').getByRole('button', { name: t.tree.showHere, exact: true })).toBeVisible();

  await rethink(fact(app, BIRTH));
  await waiting(fact(app, BIRTH));
  await expect(fact(app, NAME), 'інших рішень не зачеплено').toContainText(t.finds.yesDone);
  await expect(fact(app, MOTRIA)).toContainText(t.finds.noDone);
  let p = await showIvan(app);
  await expect(app.person('Іван Григорович')).toContainText('бл. 1910 – 1943');
  await expect(p).toContainText('Ганчаренко Іоаннъ');
  await expect(p.getByText('24.09.1908')).toHaveCount(0);

  // І вирішити можна інакше: цього разу лишити стару дату головною
  await finds(app);
  await yes(fact(app, BIRTH));
  await fact(app, BIRTH).getByRole('button', { name: /^Та, що була: бл\. 1910/ }).click();
  p = await showIvan(app);
  await expect(app.person('Іван Григорович')).toContainText('бл. 1910 – 1943');
  await expect(p).toContainText('Інша версія: 24.09.1908 за старим календарем');
});

test('E01-REQ-09 — «Змінити рішення» після перезавантаження: і для прийнятого, і для відхиленого', async ({ app, page }) => {
  await app.example();
  await finds(app);
  await yes(fact(app, BIRTH));
  await fact(app, BIRTH).getByRole('button', { name: /^Із запису: 24\.09\.1908/ }).click();
  await fact(app, MOTRIA).getByRole('button', { name: t.finds.no, exact: true }).click();
  await app.stored((s) => s.undo.length === 2, 'example');
  await page.reload();
  await rethink(fact(app, BIRTH));
  await waiting(fact(app, BIRTH));
  await rethink(fact(app, MOTRIA));
  await waiting(fact(app, MOTRIA));
  await showIvan(app);
  await expect(app.person('Іван Григорович')).toContainText('бл. 1910 – 1943');
});

test('E01-REQ-09 — скасоване «Змінити рішення» повертає прийняту дату', async ({ app }) => {
  await app.example();
  await finds(app);
  await yes(fact(app, BIRTH));
  await fact(app, BIRTH).getByRole('button', { name: /^Із запису: 24\.09\.1908/ }).click();
  await rethink(fact(app, BIRTH));
  await waiting(fact(app, BIRTH));
  await app.toast.getByRole('button', { name: t.tree.undo, exact: true }).click();
  await expect(fact(app, BIRTH)).toContainText(t.finds.yesDone);
  await showIvan(app);
  await expect(app.person('Іван Григорович')).toContainText('1908 – 1943');
});

test('E01-REQ-09 — «Змінити рішення» діє й тоді, коли після прийняття в панелі вибрали іншу головну дату', async ({ app }) => {
  await app.example();
  await finds(app);
  await yes(fact(app, BIRTH));
  await fact(app, BIRTH).getByRole('button', { name: /^Із запису: 24\.09\.1908/ }).click();
  const p = await showIvan(app);
  await p.getByRole('button', { name: t.panel.makeMain, exact: true }).click();
  await expect(app.person('Іван Григорович')).toContainText('бл. 1910 – 1943');
  await finds(app);
  await rethink(fact(app, BIRTH));
  await waiting(fact(app, BIRTH));
});
