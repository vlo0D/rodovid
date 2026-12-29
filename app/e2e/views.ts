import { stressFamily } from '../src/core/fixtures';
import { sampleTree } from '../src/data/sample';
import { expect, t, type App, type Tree } from './app';
import { family } from './family';

const go = async (app: App, section: string) => { await app.page.getByRole('navigation', { name: t.nav.label }).getByRole('button', { name: new RegExp(`^${section}\\d*$`) }).click(); };
const press = (app: App, name: string) => app.page.getByRole('button', { name, exact: true }).click();
/** Через пошук: на телефоні прадіди спершу згорнуті. */
const find = async (app: App, q: string, name: RegExp) => { await app.page.getByRole('searchbox', { name: t.search.label, exact: true }).fill(q); await app.page.locator('.res').getByRole('button', { name }).click(); };
/** Родина з усіма складними випадками, довгим іменем і тринадцятьма дітьми. */
const hard = (app: App) => app.load(stressFamily());
/** Один запис із покажчика: скану немає, є адреса першоджерела. */
export const ARK = 'https://www.familysearch.org/ark:/61903/1:1:TEST-123';
export const records = (more: Partial<Tree['materials'][string]> = {}): Tree => {
  const s = sampleTree('uk');
  return { ...s, proposals: {}, citations: {}, materials: { zapys: { id: 'zapys', type: 'birth', title: 'Народження 9.02.1851', year: 1851, text: `Народження 9.02.1851: Лукаш\n\nплівка 001234567, кадр 12\n\n${ARK}`, checked: false, people: [s.me], ...more } } };
};
const LONG = 'Нечуй-Левицька-Квітка-Основ’яненко Олександра-Анастасія Єлизавета Костянтинівна';

/** Кожен екран, панель, діалог і переглядач застосунку. dialog — що саме перевіряти, коли відкрито діалог. */
export const VIEWS: Record<string, (app: App) => Promise<unknown>> = {
  'початок': (a) => a.home(),
  'початок, «Хто ви?» з помилкою': async (a) => { await a.home(); await press(a, t.start.own); await a.dialog(t.start.who).getByRole('button', { name: t.start.go, exact: true }).click(); await expect(a.dialog(t.start.who).getByRole('status')).not.toBeEmpty(); },
  'вхід для родини': async (a) => { await family(a.page); await expect(a.page.getByLabel(t.gate.password, { exact: true })).toBeVisible(); },
  'дерево, «Хто ви?»': async (a) => { await hard(a); await press(a, t.menu.open); await a.page.getByRole('button', { name: new RegExp(`^${t.menu.me}`) }).click(); await expect(a.dialog(t.menu.which).getByRole('listitem').first()).toBeVisible(); },
  'дерево, приклад': (a) => a.example(),
  'дерево схемою': async (a) => { await a.example(); await a.look('scheme'); },
  'дерево схемою, складна родина, картка відкрита': async (a) => { await hard(a); await a.look('scheme'); await a.tree.locator('.main').nth(1).click(); await expect(a.panel).toBeVisible(); },
  'дерево вшир, складна родина, усе розгорнуто, картка відкрита': async (a) => { await hard(a); await a.page.getByRole('button', { name: t.family.siblings, exact: true }).click(); await a.page.getByRole('button', { name: new RegExp(`^(${t.tree.allGens}|${t.tree.shortGens})$`) }).click(); await a.still(); await a.tree.locator('.cell.root .main').click(); await expect(a.panel).toBeVisible(); },
  'дерево, щойно почате': (a) => a.own(),
  'дерево, складна родина з розгорнутими картками': async (a) => { await hard(a); await a.look('scheme'); await a.cardOf('Іван Петрович').getByRole('button', { name: '1 брат', exact: true }).click(); await a.tree.getByRole('button', { name: /^13 дітей/ }).first().click(); await expect(a.person('Дитина13').or(a.person('Дитина1')).first()).toBeAttached(); },
  'дерево, пошук': async (a) => { await a.example(); await a.page.getByRole('searchbox', { name: t.search.label, exact: true }).fill('гончаренко'); await expect(a.page.locator('.res li').first()).toBeVisible(); },
  'дерево, нічого не знайдено': async (a) => { await a.example(); await a.page.getByRole('searchbox', { name: t.search.label, exact: true }).fill('щщщщ'); await expect(a.page.getByText(t.search.none, { exact: true })).toBeVisible(); },
  'панель, «Про людину» зі скановими фактами': async (a) => { await a.example(); await find(a, 'гончаренко іван', /^Гончаренко Іван Григорович/); await expect(a.panelOf('Гончаренко Іван Григорович')).toBeVisible(); },
  'панель, «Родина» з довгим іменем і 13 дітьми': async (a) => { await hard(a); await find(a, 'основяненко', new RegExp(`^${LONG}`)); await a.tab(t.panel.family); await expect(a.panel.getByRole('button', { name: /Дитина13/ })).toBeAttached(); },
  'панель, «Матеріали»': async (a) => { await a.example(); await a.open('Петро Іванович'); await a.tab(t.panel.materials); await expect(a.panel.locator('.tile').first()).toBeVisible(); },
  'панель, вибір «Кого додати?» у людини з двома шлюбами': async (a) => { await a.example(); await a.open('Василь Якович'); await a.panel.getByRole('button', { name: t.panel.add, exact: true }).click(); },
  'форма брата чи сестри з усіма запитаннями': async (a) => { await a.example(); await a.open('Ірина Василівна'); const d = await a.add(t.add.sibling); await a.fill(d, { sex: 'Сестра', given: 'Оксана', surname: 'Бойко', birth: 'весна 1961' }); await a.choose(d, t.form.sharedOnly.m('Василь')); await d.getByText(t.form.more, { exact: true }).click(); await expect(d.getByText(t.form.similar, { exact: true })).toBeVisible(); },
  'форма змін': async (a) => { await a.example(); await a.open('Петро Іванович'); await press(a, t.panel.edit); await expect(a.dialog(t.form.titles.edit)).toBeVisible(); },
  'форма з помилкою «Напишіть ім’я»': async (a) => { await a.own(); await a.open('Оксана'); const d = await a.add(t.add.father); await a.fill(d, { surname: '' }); await d.getByRole('button', { name: t.form.save, exact: true }).click(); await expect(d.getByRole('status')).toContainText('Напишіть ім’я'); },
  'діалог видалення': async (a) => { await a.example(); await a.open('Петро Іванович'); await press(a, t.panel.remove); await expect(a.page.getByRole('dialog')).toBeVisible(); },
  'матеріали': async (a) => { await a.example(); await go(a, t.nav.materials); await expect(a.page.locator('.tile').first()).toBeVisible(); },
  'скан': async (a) => { await a.example(); await go(a, t.nav.materials); await a.page.locator('.tile').first().click(); await expect(a.page.locator('.pic svg')).toBeVisible(); },
  'запис без скана': async (a) => { await a.load(records()); await go(a, t.nav.materials); await a.page.locator('.tile').first().click(); await expect(a.page.getByText(t.mats.noScanHere, { exact: true })).toBeVisible(); },
  'матеріали, порожньо': async (a) => { await a.own(); await go(a, t.nav.materials); await expect(a.page.getByRole('heading', { name: t.mats.empty, exact: true })).toBeVisible(); },
  'новий матеріал': async (a) => { await a.example(); await a.open('Петро Іванович'); await a.tab(t.panel.materials); await press(a, t.panel.addMat); await expect(a.dialog(t.mats.formTitle)).toBeVisible(); },
  'переглядач скана': async (a) => { await a.example(); await go(a, t.nav.materials); await a.page.locator('.tile').filter({ hasText: 'Запис про шлюб Івана й Параски' }).click(); await expect(a.page.getByRole('dialog').locator('svg').first()).toBeVisible(); },
  'знахідки із запитанням про дату': async (a) => { await a.example(); await go(a, t.nav.finds); await a.page.locator('li.fact').first().getByRole('button', { name: t.finds.yes, exact: true }).click(); await expect(a.page.getByRole('group', { name: t.finds.which, exact: true })).toBeVisible(); },
  'знахідки, прийнято й відхилено': async (a) => { await a.example(); await go(a, t.nav.finds); await a.page.locator('li.fact').nth(1).getByRole('button', { name: t.finds.yes, exact: true }).click(); await a.page.locator('li.fact').nth(2).getByRole('button', { name: t.finds.no, exact: true }).click(); await expect(a.page.locator('li.fact').nth(2)).toContainText(t.finds.noDone); },
  'знахідки, порожньо': async (a) => { await a.own(); await a.page.goto('/#/t/own/finds'); await expect(a.page.getByRole('heading', { name: t.finds.empty, exact: true })).toBeVisible(); },
  'меню «Ще» з підтвердженням стирання': async (a) => { await a.own(); await press(a, t.menu.open); await press(a, t.menu.wipe); await expect(a.page.getByText(t.menu.wipeSure, { exact: true })).toBeVisible(); },
};
