import { expect, test as base, type Locator, type Page } from '@playwright/test';
import type { Tree } from '../src/core/types';
import { uk as t } from '../src/i18n/uk';

export { expect, t };
export type { Locator, Page, Tree };

export type Look = 'family' | 'scheme' | 'list';
export const VIEW: Record<Look, string> = { family: '.scheme.rows', scheme: '.scheme:not(.rows)', list: '.steps' };
export const PHONE = { width: 390, height: 844 };
export const DESK = { width: 1300, height: 850 };

/** Дії людини на сторінці: усе через підписи й ролі, як це робить людина або програма для незрячих. */
export class App {
  constructor(readonly page: Page) {}

  // ---------- початок ----------
  async home() {
    await this.page.goto('/');
    await expect(this.page.getByRole('heading', { name: t.start.title, exact: true })).toBeVisible();
  }
  /** Нове дерево: «Ви» — одна людина. */
  async own(me: { given: string; surname?: string; birth?: string; sex?: 'Жінка' | 'Чоловік' } = { given: 'Оксана', surname: 'Левченко', birth: '1985', sex: 'Жінка' }) {
    await this.home();
    await this.page.getByRole('button', { name: t.start.own, exact: true }).click();
    const d = this.dialog(t.start.who);
    await d.getByLabel(t.form.given, { exact: true }).fill(me.given);
    if (me.surname) await d.getByLabel(t.form.surname, { exact: true }).fill(me.surname);
    if (me.birth) await d.getByLabel(t.form.birth, { exact: true }).fill(me.birth);
    if (me.sex) await this.choose(d, me.sex);
    await d.getByRole('button', { name: t.start.go, exact: true }).click();
    await expect(d).toBeHidden();
    await this.ready();
  }
  async example() {
    await this.home();
    await this.page.getByRole('button', { name: new RegExp(`^${t.start.example}`) }).click();
    await this.ready();
    await this.still();
  }
  /** Відкриває готове дерево тим самим шляхом, що й людина: «Відкрити файл». */
  async load(tree: Tree, files: Record<string, string> = {}) {
    await this.home();
    await this.page.getByLabel(t.start.file, { exact: true }).setInputFiles(asFile({ format: 'rodovid', tree, files }));
    await this.ready();
    await this.still();
  }

  // ---------- дерево ----------
  /** Родина, предки чи список: перемикач над деревом, а на телефоні під пальцем унизу. */
  async look(kind: Look) {
    await this.page.getByRole('group', { name: t.tree.look, exact: true }).getByRole('button', { name: t.tree[kind], exact: true }).click();
    await expect(this.page.locator(VIEW[kind])).toBeVisible();
    await this.still();
  }
  /** Дерево намальовано: видно хоча б одну людину (сам список на схемі не має розміру). */
  async ready() { await expect(this.tree.getByRole('button').first()).toBeVisible(); }
  get tree(): Locator { return this.page.getByRole('list', { name: t.tree.label, exact: true }); }
  /** Кнопка людини в дереві за точним написом імені: «Петро Іванович» на картці, «Галина Іванівна» у рядку. */
  person(name: string): Locator {
    return this.tree.getByRole('button').filter({ has: this.page.getByText(name, { exact: true }) });
  }
  /** Та сама картка за ідентифікатором: у великих деревах імена повторюються. */
  byId(id: string): Locator { return this.tree.locator(`[data-p="${id}"]`).first(); }
  /** Картка, у якій стоїть людина. */
  cardOf(name: string): Locator { return this.tree.locator('[data-key],[data-step]').filter({ has: this.page.locator('.main').getByText(name, { exact: true }) }); }
  async open(name: string): Promise<Locator> {
    await this.person(name).first().click();
    await expect(this.panel).toBeVisible();
    return this.panel;
  }

  // ---------- панель ----------
  get panel(): Locator { return this.page.getByRole('complementary', { name: new RegExp(`^${t.panel.label}: `) }); }
  panelOf(fullName: string): Locator { return this.page.getByRole('complementary', { name: `${t.panel.label}: ${fullName}`, exact: true }); }
  async tab(name: string) { await this.panel.getByRole('tab', { name: new RegExp(`^${name}\\d*$`) }).click(); }
  /** «+ Додати родича» → потрібний зв'язок. */
  async add(kind: string): Promise<Locator> {
    await this.panel.getByRole('button', { name: t.panel.add, exact: true }).click();
    await this.panel.getByRole('group', { name: t.panel.addWho, exact: true }).getByRole('button', { name: kind, exact: true }).click();
    const d = this.page.getByRole('dialog');
    await expect(d).toBeVisible();
    return d;
  }

  // ---------- форми ----------
  dialog(name: string): Locator { return this.page.getByRole('dialog', { name, exact: true }); }
  /** Вибраний перемикач має в назві ще й намальовану галочку: «✓ Сестра». */
  radio(where: Locator, option: string): Locator { return where.getByRole('radio', { name: new RegExp(`^(✓ )?${esc(option)}$`) }); }
  async choose(where: Locator, option: string) { await this.radio(where, option).check(); }
  async fill(d: Locator, v: { sex?: string; given?: string; patronymic?: string; surname?: string; maiden?: string; birth?: string; death?: string }) {
    if (v.sex) await this.choose(d.getByRole('group', { name: t.form.sex, exact: true }), v.sex);
    if (v.given !== undefined) await d.getByLabel(t.form.given, { exact: true }).fill(v.given);
    if (v.patronymic !== undefined) await d.getByLabel(t.form.patronymic, { exact: true }).fill(v.patronymic);
    if (v.surname !== undefined) await surname(d).fill(v.surname);
    if (v.maiden !== undefined) await d.getByRole('textbox', { name: new RegExp(`^(${t.form.maiden}|${t.form.maidenF})$`) }).fill(v.maiden);
    if (v.birth !== undefined) await d.getByRole('textbox', { name: new RegExp(`^${t.form.birth}`) }).fill(v.birth);
    if (v.death !== undefined) await d.getByRole('textbox', { name: new RegExp(`^${t.form.death}`) }).fill(v.death);
  }
  async save(d: Locator) {
    await d.getByRole('button', { name: t.form.save, exact: true }).click();
    await expect(d).toBeHidden();
  }
  /** Відкрити людину → додати родича → зберегти. */
  async addTo(name: string, kind: string, v: Parameters<App['fill']>[1]) {
    if (!(await this.panel.isVisible()) || !(await this.panel.getByRole('heading', { level: 2 }).innerText()).includes(name)) await this.open(name);
    const d = await this.add(kind);
    await this.fill(d, v);
    await this.save(d);
  }
  get toast(): Locator { return this.page.locator('.toast'); }

  // ---------- очікування ----------
  /** Чекає, доки сторінка справді стане: анімацій немає, а дерево 12 кадрів поспіль на тому самому місці. */
  async still() {
    await this.page.evaluate(() => new Promise<void>((done) => {
      let last = '', same = 0;
      const look = () => {
        const s = [...document.querySelectorAll<HTMLElement>('.scroll,.steps,.panel,dialog')].map((e) => { const r = e.getBoundingClientRect(); return [e.scrollLeft, e.scrollTop, r.left, r.top, r.width].join(); }).join('|');
        const busy = document.getAnimations().some((a) => a.playState === 'running');
        same = s === last && !busy ? same + 1 : 0;
        last = s;
        if (same >= 12) done(); else requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    }));
  }
  /** Чекає, доки дерево записано в сховище браузера, і повертає записане. */
  async stored(ok: (s: Saved) => boolean = () => true, slot: 'own' | 'example' = 'own'): Promise<Saved> {
    let got: Saved | null = null;
    await expect.poll(async () => {
      got = await this.page.evaluate((k) => new Promise<Saved | null>((ok, no) => {
        const q = indexedDB.open('rodovid');
        q.onerror = () => no(q.error);
        q.onsuccess = () => { const g = q.result.transaction('trees').objectStore('trees').get(k); g.onsuccess = () => { ok(g.result ?? null); q.result.close(); }; g.onerror = () => no(g.error); };
      }), slot);
      return !!got && ok(got);
    }, { message: 'дерево має записатися в сховище браузера' }).toBe(true);
    return got!;
  }
}
export interface Saved { tree: Tree; undo: { label: string }[]; redo: { label: string }[]; seq: number }

export const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const surname = (d: Locator) => d.getByRole('textbox', { name: t.form.surname, exact: true });
export const asFile = (data: unknown, name = 'rodovid.json') => ({ name, mimeType: 'application/json', buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)) });

/** Кожен тест має свій чистий браузер; помилка в консолі чи на сторінці валить тест. */
export const test = base.extend<{ app: App; noise: string[]; first: Look | 'ancestors' | null }>({
  /** Вигляд, який людина вже обрала раніше; ancestors — схема предків на широкому екрані, список на вузькому. */
  first: [null, { option: true }],
  noise: async ({ page }, use) => {
    const noise: string[] = [];
    page.on('pageerror', (e) => noise.push(`помилка сторінки: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') noise.push(`консоль: ${m.text()}`); });
    await use(noise);
    expect(noise, 'помилки на сторінці під час тесту').toEqual([]);
  },
  app: async ({ page, noise: _, first }, use) => {
    if (first) await page.addInitScript((k) => { if (!localStorage.getItem('rodovid.look')) localStorage.setItem('rodovid.look', k !== 'ancestors' ? k : innerWidth < 700 ? 'list' : 'scheme'); }, first);
    await use(new App(page));
  },
});

/** Відома помилка застосунку: тест правильний, тож чекає на виправлення. E2E_ALL=1 запускає і такі. */
export const bug = (why: string) => test.fixme(!process.env.E2E_ALL, why);

// ---------- INV-1: чи стоїть картка на місці ----------
/**
 * Натискає точку на екрані, як палець чи миша. Звичайний click() сам прокручує дерево до кнопки, і замір показав би чужий зсув.
 * Кнопка має вже бути на екрані й нічим не закрита.
 */
export async function tap(l: Locator) {
  const p = await l.evaluate((e) => {
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    return { x, y, free: !!top && (e.contains(top) || top.contains(e)), by: top?.outerHTML.slice(0, 120) };
  });
  expect(p.free, `кнопка має бути видна й вільна, а в її центрі: ${p.by}`).toBe(true);
  await l.page().mouse.click(p.x, p.y);
}
/** Прокручує дерево, як людина пальцем: верх картки за `below` px від верху дерева, на схемі ще й увесь її правий край. */
export async function bring(app: App, id: string, below = 14) {
  await app.byId(id).evaluate((e, gap) => {
    const box = e.closest<HTMLElement>('.scroll,.steps')!, card = e.closest('[data-key],[data-step]')!;
    const c = card.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.scrollTop += c.top - b.top - gap;
    if (box.matches('.scroll') && c.right > b.right - 30) box.scrollLeft += c.right - b.right + 30;
  }, below);
  await app.still();
}
export interface Shift { x: number; y: number; worst: number; frames: number }
/**
 * Міряє, наскільки зсунулася картка людини (id) від початку дії до повної зупинки, і найбільший стрибок посередині.
 * Точка відліку — лівий верхній кут картки на екрані; кожен кадр шукаємо картку наново, бо React може її перемалювати.
 */
export async function shift(app: App, id: string, act: () => Promise<void>): Promise<Shift> {
  await app.still();
  await app.page.evaluate((key) => {
    const at = () => { const e = document.querySelector(`ul[aria-label] .main[data-p="${CSS.escape(key)}"]`)?.closest('[data-key],[data-step]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top] as const; };
    const w = window as never as { track: { from: readonly [number, number]; at: typeof at; worst: number; frames: number; on: boolean } };
    const from = at();
    if (!from) throw new Error(`Картки ${key} немає в дереві`);
    w.track = { from, at, worst: 0, frames: 0, on: true };
    const look = () => { if (!w.track.on) return; const p = at(); if (p) { w.track.frames++; w.track.worst = Math.max(w.track.worst, Math.hypot(p[0] - from[0], p[1] - from[1])); } requestAnimationFrame(look); };
    requestAnimationFrame(look);
  }, id);
  await act();
  await app.still();
  const s = await app.page.evaluate(() => {
    const { track } = window as never as { track: { from: readonly [number, number]; at: () => readonly [number, number] | null; worst: number; frames: number; on: boolean } };
    track.on = false;
    const p = track.at();
    return p && { x: p[0] - track.from[0], y: p[1] - track.from[1], worst: track.worst, frames: track.frames };
  });
  if (!s) throw new Error(`Картка ${id} зникла з дерева`);
  test.info().annotations.push({ type: 'зсув, px', description: `x ${s.x.toFixed(2)}, y ${s.y.toFixed(2)}, найбільше під час руху ${s.worst.toFixed(2)}` });
  return s;
}
/** Поріг із вимоги: 2 px у кінці й у кожному кадрі дорогою. */
export function onPlace(s: Shift, limit = 2) {
  expect(Math.hypot(s.x, s.y), `картка дії зсунулася на x ${s.x.toFixed(1)}, y ${s.y.toFixed(1)}`).toBeLessThanOrEqual(limit);
  expect(s.worst, 'картка дії стрибнула під час дії').toBeLessThanOrEqual(limit);
}
