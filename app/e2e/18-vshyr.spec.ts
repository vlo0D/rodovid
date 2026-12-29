import type { Page } from '@playwright/test';
import { sampleTree } from '../src/data/sample';
import { DESK, expect, PHONE, t, tap, test } from './app';

const tools = (page: Page) => page.getByRole('group', { name: t.tree.tools, exact: true });
const MINE = new RegExp(`${t.tree.mine}$`);

test.describe('пошук, комп’ютер', () => {
  test.use({ viewport: DESK });

  test('пошук знає спорідненість і не ховає решти людей', async ({ app, page }) => {
    await app.example();
    const search = page.getByRole('searchbox', { name: t.search.label, exact: true });
    await search.fill('прабаб');
    await expect(page.locator('.res li').first()).toContainText('Прабабуся');
    await search.fill('гончаренко');
    const all = Object.values(sampleTree('uk').claims).filter((c) => c.name && [c.name.surname].includes('Гончаренко')).map((c) => c.person);
    expect(await page.locator('.res li').count()).toBeGreaterThanOrEqual(new Set(all).size);
  });
});

for (const [where, viewport] of [['комп’ютер', DESK], ['телефон', PHONE]] as const) test.describe(`дерево від іншої людини, ${where}`, () => {
  test.use({ viewport, first: 'ancestors' });
  test('будується від неї, «Ви» лишається собою, а «Назад» і «До мого дерева» повертають', async ({ app, page }) => {
    await app.example();
    const me = await app.tree.locator('.kin', { hasText: new RegExp(`^${t.you}$`) }).locator('xpath=..').getAttribute('data-p');
    const search = page.getByRole('searchbox', { name: t.search.label, exact: true });
    await search.fill('Василь Якович');
    await page.locator('.res').getByRole('button').first().click();
    const who = (await app.panel.getByRole('heading', { level: 2 }).innerText()).replace(/\s+/g, ' ');
    await app.panel.getByRole('button', { name: t.panel.from, exact: true }).click();
    await app.ready();
    const first = app.tree.locator('.main').first();
    expect(who).toContain((await first.locator('.gn').innerText()).split(' ')[0]);
    await expect(first.locator('.kin')).not.toHaveText(t.you);
    await expect(app.tree.locator('.tg[aria-expanded=true]').filter({ hasText: /дит/ }).first(), 'дітей нового початку видно одразу').toBeVisible();
    await expect(app.panel.getByRole('button', { name: t.panel.from, exact: true })).toHaveCount(0);
    await page.goBack();
    await expect(first).toHaveAttribute('data-p', me!);
    await page.goForward();
    await expect(first).not.toHaveAttribute('data-p', me!);
    await app.panel.getByRole('button', { name: t.panel.close, exact: true }).click();
    await tools(page).getByRole('button', { name: MINE }).click();
    await expect(first).toHaveAttribute('data-p', me!);
    await expect(page).not.toHaveURL(/c=/);
  });

  test('з картки людини вертаються там само, де пішли, і картка лишається відкритою', async ({ app, page }) => {
    await app.example();
    await page.getByRole('searchbox', { name: t.search.label, exact: true }).fill('Василь Якович');
    await page.locator('.res').getByRole('button').first().click();
    const p = new URL(page.url().replace('#', '')).searchParams.get('p');
    await app.panel.getByRole('button', { name: t.panel.from, exact: true }).click();
    await app.panel.getByRole('button', { name: MINE }).click();
    await expect(page).not.toHaveURL(/[?&]c=/);
    await expect(app.panel).toBeVisible();
    expect(new URL(page.url().replace('#', '')).searchParams.get('p')).toBe(p);
    await expect(app.panel.getByRole('button', { name: MINE })).toHaveCount(0);
  });

  test('від однієї людини до іншої: «Назад» веде тими самими кроками', async ({ app, page }) => {
    await app.example();
    const first = app.tree.locator('.main').first(), roots = [await first.getAttribute('data-p')];
    for (const q of ['Марія Федорівна', 'Василь Якович']) {
      await page.getByRole('searchbox', { name: t.search.label, exact: true }).fill(q);
      await page.locator('.res').getByRole('button').first().click();
      await app.panel.getByRole('button', { name: t.panel.from, exact: true }).click();
      await expect(first).not.toHaveAttribute('data-p', roots.at(-1)!);
      roots.push(await first.getAttribute('data-p'));
      await app.panel.getByRole('button', { name: t.panel.close, exact: true }).click();
    }
    for (const was of [roots[1]!, roots[0]!]) { await expect(async () => { await page.goBack(); expect(await first.getAttribute('data-p')).toBe(was); }).toPass({ timeout: 5000 }); }
  });

  test('«Покоління» відкриває всіх предків і не чіпає братів і сестер, повторне натискання вертає', async ({ app, page }) => {
    await app.example();
    const seen = () => app.tree.locator('.main[data-p]').evaluateAll((e) => e.map((x) => (x as HTMLElement).dataset.p!));
    const tree = sampleTree('uk'), up = new Set([tree.me]);
    for (const id of up) for (const l of Object.values(tree.links)) if (l.child === id && l.parent && l.type === 'birth' && l.status !== 'rejected') up.add(l.parent);
    const start = await seen(), all = tools(page).getByRole('button', { name: viewport === DESK ? t.tree.allGens : t.tree.shortGens, exact: true });
    await expect(all).toHaveAttribute('aria-pressed', 'false');
    await all.click();
    await app.still();
    expect(new Set(await seen())).toEqual(up);
    await expect(all).toHaveAttribute('aria-pressed', 'true');
    await all.click();
    await app.still();
    expect(await seen()).toEqual(start);
  });
});

test('щойно почате дерево: розкривати нічого, тож обидві кнопки бліді, але на місці', async ({ app, page }) => {
  await page.setViewportSize(DESK);
  await app.own();
  for (const name of [t.tree.allGens, t.family.siblings]) await expect(tools(page).getByRole('button', { name, exact: true })).toHaveAttribute('aria-disabled', 'true');
});

test('рядок над деревом не змінюється, коли перемикають схему й список', async ({ app, page }) => {
  await page.setViewportSize(DESK);
  await app.example();
  const row = () => tools(page).getByRole('button').evaluateAll((e) => e.map((x) => { const r = x.getBoundingClientRect(); return [x.textContent, r.x, r.y, r.width]; }));
  const was = await row();
  await tools(page).getByRole('button', { name: t.tree.list, exact: true }).click();
  await expect(page.locator('.steps')).toBeVisible();
  expect(await row()).toEqual(was);
  for (const name of [t.tree.allGens, t.family.siblings]) await tools(page).getByRole('button', { name, exact: true }).click();
  expect((await row()).map((x) => x.slice(1)), 'і коли розкривають покоління та братів і сестер').toEqual(was.map((x) => x.slice(1)));
  await tools(page).getByRole('button', { name: t.tree.scheme, exact: true }).click();
  await expect(page.locator('.scheme')).toBeVisible();
  expect((await row()).map((x) => x.slice(1))).toEqual(was.map((x) => x.slice(1)));
});

test.describe('схема на телефоні', () => {
  test.use({ viewport: PHONE });
  test('два покоління видно цілком, «Умістити на екран» показує всі, а аркуш не закриває натиснутої картки', async ({ app, page }) => {
    await app.example();
    await app.look('scheme');
    const inside = async (name: string) => { const b = (await app.cardOf(name).first().boundingBox())!; expect(b.x, name).toBeGreaterThanOrEqual(0); expect(b.x + b.width, name).toBeLessThanOrEqual(PHONE.width); return b; };
    for (const name of ['Олена Андріївна', 'Андрій Петрович', 'Ірина Василівна']) await inside(name);
    await tap(app.person('Ірина Василівна').first());
    await expect(app.panelOf('Гончаренко Ірина Василівна')).toBeVisible();
    await app.still();
    const card = await inside('Ірина Василівна'), sheet = (await app.panel.boundingBox())!;
    expect(card.y + Math.min(card.height, 64), 'ім’я над аркушем').toBeLessThanOrEqual(sheet.y);
    await app.panel.getByRole('button', { name: t.panel.close, exact: true }).click();
    await page.getByRole('button', { name: t.tree.fit, exact: true }).click();
    await app.still();
    for (const name of ['Олена Андріївна', 'Петро Іванович', 'Марія Федорівна']) await inside(name);
  });
  test('на найменшому телефоні кнопки внизу аркуша видно цілком', async ({ app, page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await app.example();
    await app.open('Андрій Петрович');
    await app.still();
    const b = (await app.panel.getByRole('button', { name: t.panel.add, exact: true }).boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(640);
  });
  test('поворот телефона зі схемою лишає схему й людину на екрані (V-12)', async ({ app, page }) => {
    await app.example();
    await app.look('scheme');
    await app.open('Ірина Василівна');
    for (const size of [{ width: 844, height: 390 }, PHONE]) {
      await page.setViewportSize(size);
      await expect(page.locator('.scheme')).toBeVisible();
      await app.still();
      await expect(app.person('Ірина Василівна').first()).toBeInViewport();
    }
  });
});
