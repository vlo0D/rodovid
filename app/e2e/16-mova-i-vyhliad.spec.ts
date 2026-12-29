import AxeBuilder from '@axe-core/playwright';
import { en } from '../src/i18n/en';
import { DESK, expect, PHONE, t, test, type App, type Page } from './app';

const openMenu = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
/** Видимі написи й підказки кирилицею. Назва мови в перемикачі й цитати з документів — навмисно мовою оригіналу. */
const cyrillic = (page: Page) => page.evaluate(() => {
  const bad: string[] = [], own = 'svg[role=img],[lang=uk],.q,.choice label';
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const n = walk.currentNode, e = n.parentElement!; if (/[а-яіїєґ]/i.test(n.textContent!) && !e.closest(own) && e.checkVisibility()) bad.push(n.textContent!.trim()); }
  for (const e of document.querySelectorAll('[aria-label],[title],[placeholder]')) for (const a of ['aria-label', 'title', 'placeholder']) if (/[а-яіїєґ]/i.test(e.getAttribute(a) ?? '')) bad.push(`${a}: ${e.getAttribute(a)}`);
  return bad;
});

test('E01-REQ-16 — мова вибирається на початку, лишається після перезавантаження й перемикається назад', async ({ app, page }) => {
  await app.home();
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(page.getByRole('heading', { name: en.start.title, exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveTitle(en.app);
  await page.reload();
  await expect(page.getByRole('heading', { name: en.start.title, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Українська', exact: true }).click();
  await expect(page.getByRole('heading', { name: t.start.title, exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
});

test('E01-REQ-16 — зміна мови в меню не чіпає внесеного: людина, дата й журнал ті самі', async ({ app, page }) => {
  await app.own();
  await app.addTo('Оксана', t.add.father, { given: 'Іван', birth: 'близько 1890' });
  const before = (await app.stored((s) => Object.keys(s.tree.persons).length === 2)).tree;
  await openMenu(page, t.menu.open);
  await page.getByRole('radio', { name: 'English' }).check(); // не через назву діалогу: вона теж перекладається
  await expect(page.getByRole('dialog', { name: en.menu.title, exact: true })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: en.form.close, exact: true }).click();
  const father = page.getByRole('list', { name: en.tree.label, exact: true }).getByRole('button').filter({ hasText: 'Іван' });
  await expect(father).toContainText('c. 1890');
  await expect(page.getByRole('button', { name: en.tree.undo, exact: true })).toHaveAttribute('title', 'Undo: Added: Левченко Іван');
  expect((await app.stored()).tree).toEqual(before);
  // Дату, яку показано англійською, можна зберегти без змін
  await father.click();
  await page.getByRole('button', { name: en.panel.edit, exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('textbox', { name: new RegExp(`^${en.form.birth}`) })).toHaveValue('c. 1890');
  await page.getByRole('dialog').getByRole('button', { name: en.form.save, exact: true }).click();
  await expect(app.toast).toContainText(en.done.same);
  expect((await app.stored()).tree).toEqual(before);
});

test.describe('браузер англійською', () => {
  test.use({ locale: 'en-CA', timezoneId: 'America/Toronto' });
  const start = async (page: Page) => { await page.goto('/'); await page.getByRole('button', { name: new RegExp(`^${en.start.example}`) }).click(); await expect(page.getByRole('list', { name: en.tree.label, exact: true }).getByRole('button').first()).toBeVisible(); };
  const SCREENS: Record<string, (page: Page) => Promise<unknown>> = {
    'початок': async () => {},
    'дерево': start,
    'людина': async (p) => { await start(p); await p.goto('/#/t/example/tree?p=ivan'); await expect(p.getByRole('complementary')).toBeVisible(); },
    'родина': async (p) => { await start(p); await p.goto('/#/t/example/tree?p=vasyl'); await p.getByRole('tab', { name: /^Family/ }).click(); },
    'форма': async (p) => { await start(p); await p.goto('/#/t/example/tree?p=petro&d=edit.petro'); await expect(p.getByRole('dialog')).toBeVisible(); },
    'видалення': async (p) => { await start(p); await p.goto('/#/t/example/tree?p=petro&d=remove.petro'); await expect(p.getByRole('dialog')).toBeVisible(); },
    'матеріали': async (p) => { await start(p); await p.goto('/#/t/example/materials'); await expect(p.locator('.tile').first()).toBeVisible(); },
    'меню': async (p) => { await start(p); await openMenu(p, en.menu.open); await expect(p.getByRole('dialog')).toBeVisible(); },
  };
  for (const [px, size] of [['320', { width: 320, height: 640 }], ['1300', DESK]] as const) for (const [name, open] of Object.entries(SCREENS))
    test(`E01-REQ-16 — ${name} англійською: без української, без прокручування вбік, axe чистий (${px} px)`, async ({ page, noise: _ }) => {
      await page.setViewportSize(size);
      await page.goto('/');
      await expect(page.getByRole('heading', { name: en.start.title, exact: true })).toBeVisible();
      await open(page);
      expect(await cyrillic(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
    });
  test('E01-REQ-16 — приклад, якого не чіпали, перекладається; змінений лишається як є', async ({ page, noise: _ }) => {
    await start(page);
    const tree = (label: string) => page.getByRole('list', { name: label, exact: true });
    await openMenu(page, en.menu.open);
    await page.getByRole('radio', { name: 'Українська' }).check();
    await page.getByRole('dialog').getByRole('button', { name: t.form.close, exact: true }).click();
    await expect(tree(t.tree.label).getByText('Олена Андріївна', { exact: true })).toBeVisible();
    await page.goto('/#/t/example/tree?p=andrii&d=edit.andrii');
    await page.getByRole('dialog').getByLabel(t.form.given, { exact: true }).fill('Андрійко');
    await page.getByRole('dialog').getByRole('button', { name: t.form.save, exact: true }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await openMenu(page, t.menu.open);
    await page.getByRole('radio', { name: 'English' }).check();
    await page.getByRole('dialog').getByRole('button', { name: en.form.close, exact: true }).click();
    await expect(tree(en.tree.label).getByText('Андрійко Петрович', { exact: true })).toBeVisible();
  });
});

const bg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
test('E01-REQ-17 — світлий і темний вигляд вибираються в меню й лишаються після перезавантаження', async ({ app, page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await app.example();
  const light = await bg(page);
  await openMenu(page, t.menu.open);
  await app.radio(app.dialog(t.menu.title), t.menu.looks.dark).check();
  const dark = await bg(page);
  expect(dark).not.toBe(light);
  await page.reload();
  await expect.poll(() => bg(page)).toBe(dark);
  await page.emulateMedia({ colorScheme: 'dark' });
  await app.radio(app.dialog(t.menu.title), t.menu.looks.light).check();
  expect(await bg(page), 'світлий вибір сильніший за темний пристрій').toBe(light);
});

/** Колір справді червоний, а не такий, як у сусідньої кнопки. */
const red = (app: App, name: string) => app.panel.getByRole('button', { name, exact: true }).evaluate((e) => { const c = document.createElement('canvas').getContext('2d')!; c.fillStyle = getComputedStyle(e).color; c.fillRect(0, 0, 1, 1); const [r, g, b] = c.getImageData(0, 0, 1, 1).data; return r! - Math.max(g!, b!); });
for (const colorScheme of ['light', 'dark'] as const) test(`E01-REQ-17 — «Видалити» червоне, а «Змінити» ні (${colorScheme})`, async ({ app, page }) => {
  await page.emulateMedia({ colorScheme });
  await app.example();
  await app.open('Петро Іванович');
  expect(await red(app, t.panel.remove)).toBeGreaterThan(90);
  expect(await red(app, t.panel.edit)).toBeLessThan(40);
});

test('E01-REQ-08 — Ctrl+Z скасовує, Ctrl+Shift+Z повторює, а в полі вводу лишаються за текстом', async ({ app, page }) => {
  await app.own();
  await app.addTo('Оксана', t.add.father, { given: 'Іван' });
  await page.keyboard.press('Control+z');
  await expect(app.person('Іван')).toHaveCount(0);
  await page.keyboard.press('Control+Shift+z');
  await expect(app.person('Іван')).toBeVisible();
  await page.getByRole('searchbox', { name: t.search.label, exact: true }).fill('Ів');
  await page.keyboard.press('Control+z');
  await expect(app.person('Іван')).toBeVisible();
});

test('E01-REQ-12 — «+ Місце народження» в панелі відкриває форму одразу на цьому полі', async ({ app, page }) => {
  await page.setViewportSize(PHONE);
  await app.own();
  await app.open('Оксана');
  await app.panel.getByRole('button', { name: `+ ${t.panel.gap.birthPlace}`, exact: true }).click();
  const field = app.dialog(t.form.titles.edit).getByLabel(t.form.birthPlace, { exact: true });
  await expect(field).toBeFocused();
  await field.fill('Полтава');
  await app.save(app.dialog(t.form.titles.edit));
  await expect(app.panel).toContainText('Полтава');
  await expect(app.panel.getByRole('button', { name: `+ ${t.panel.gap.birthPlace}`, exact: true })).toHaveCount(0);
});
