import { syntheticTree } from '../src/core/fixtures';
import { DESK, expect, PHONE, t, test, type App, type Locator, type Page } from './app';

/** OKR-3: відгук на натискання до 300 мс, 300 людей, процесор уповільнено вчетверо. */
const LIMIT = 300, PEOPLE = 300, SLOWER = 4;

async function slow(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
}
/**
 * Час від натискання (позначка самої події, тож черга перед обробником теж рахується) до першого кадру, де видно результат.
 * done виконується в сторінці й каже, чи результат уже на екрані; n — число, потрібне для порівняння. inp — той самий відгук за міркою браузера (Event Timing).
 */
async function respond(page: Page, where: Locator, done: (n: number) => boolean, n = 0): Promise<{ ms: number; inp: number }> {
  await where.scrollIntoViewIfNeeded();
  // Під перемикачем вигляду чи повідомленням кнопку не натиснути: людина спершу посуне дерево
  await where.evaluate((e) => { const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.x + Math.min(r.width / 2, 60), r.y + r.height / 2); if (at?.closest('.mode,.zoom,.toast')) e.scrollIntoView({ block: 'center', inline: 'center' }); });
  const b = (await where.boundingBox())!;
  const spot = { x: b.x + Math.min(b.width / 2, 60), y: b.y + b.height / 2 };
  expect(await where.evaluate((e, p) => { const at = document.elementFromPoint(p.x, p.y); return at && (e.contains(at) || at.contains(e)) ? 'вільна' : `закрита: ${at?.outerHTML.slice(0, 160)}`; }, spot)).toBe('вільна');
  await page.evaluate(([src, k]) => {
    const ready = new Function(`return (${src})(${k})`) as () => boolean;
    if (ready()) throw new Error('Результат видно ще до натискання: замір нічого б не довів');
    const w = window as never as { spent: Promise<{ ms: number; inp: number }> };
    w.spent = new Promise((ok) => {
      let from = 0, inp = 0;
      const seen = new PerformanceObserver((l) => { for (const e of l.getEntries()) if ((e as never as { interactionId: number }).interactionId) inp = Math.max(inp, e.duration); });
      seen.observe({ type: 'event', durationThreshold: 16 } as never);
      addEventListener('click', (e) => { from = e.timeStamp; }, { capture: true, once: true });
      const look = () => {
        if (!from || !ready()) return void requestAnimationFrame(look);
        // Результат у цьому кадрі; повідомлення з каналу приходить уже після його малювання
        const c = new MessageChannel();
        c.port1.onmessage = () => { const ms = performance.now() - from; setTimeout(() => { seen.disconnect(); ok({ ms, inp }); }, 100); };
        requestAnimationFrame(() => c.port2.postMessage(0));
      };
      requestAnimationFrame(look);
    });
  }, [done.toString(), n] as const);
  await page.mouse.click(spot.x, spot.y);
  return page.evaluate(() => (window as never as { spent: Promise<{ ms: number; inp: number }> }).spent);
}
type Spent = { ms: number; inp: number };
/** Рахуємо найгірший із замірів: людина помічає саме його. */
const quick = (what: string, all: Spent[]) => {
  const each = all.map((r) => Math.max(r.ms, r.inp)), worst = Math.max(...each);
  test.info().annotations.push({ type: 'відгук, мс', description: `${what}: найгірше ${Math.round(worst)} (усі: ${each.map(Math.round).join(', ')})` });
  expect.soft(worst, `${what}: довше за ${LIMIT} мс`).toBeLessThanOrEqual(LIMIT);
};
const cards = (page: Page) => page.locator('.main').count();
const big = async (app: App) => {
  await app.load(syntheticTree(PEOPLE));
  expect(Object.keys((await app.stored()).tree.persons)).toHaveLength(PEOPLE);
};
/** Розкриває всіх предків: найважче дерево, яке людина може побачити. */
async function openAll(app: App) {
  if (await app.page.locator('.rows').count()) { for (const name of [t.family.siblings, new RegExp(`^(${t.tree.allGens}|${t.tree.shortGens})$`)]) await app.page.getByRole('group', { name: t.tree.tools, exact: true }).getByRole('button', { name, exact: typeof name === 'string' }).click(); return app.still(); }
  const closed = app.tree.locator('.more.closed,.tg.up[aria-expanded=false]').filter({ hasNotText: t.tree.addParents });
  while (await closed.count()) { const n = await cards(app.page); await closed.first().click(); await expect.poll(() => cards(app.page)).toBeGreaterThan(n); }
  await app.still();
}

for (const [where, size, first] of [['1300 px, родина', DESK, 'family'], ['390 px, родина', PHONE, 'family'], ['1300 px, предки', DESK, 'scheme'], ['390 px, список', PHONE, 'list'], ['390 px, предки', PHONE, 'scheme']] as const) for (const full of [false, true]) {
  test.describe(`${where}${full ? ', усіх предків розгорнуто' : ''}`, () => {
    test.use({ viewport: size, first });
    test(`E01-REQ-13 — натиснути, розгорнути, відкрити форму, зберегти, повернути: до ${LIMIT} мс (${where}${full ? ', усіх предків розгорнуто' : ''})`, async ({ app, page }) => {
      test.setTimeout(60_000);
      await big(app);
      if (full) await openAll(app);
      test.info().annotations.push({ type: 'карток на схемі', description: String(await cards(page)) });
      await slow(page);
      const spent: Record<string, Spent[]> = {};
      const time = async (what: string, l: Locator, done: (n: number) => boolean, n = 0) => { (spent[what] ??= []).push(await respond(page, l, done, n)); };
      const sibs = app.tree.locator('.foot .tg').first(), folds = app.tree.locator('.more:not(.plus)[aria-expanded=true],.tg.up[aria-expanded=true]');
      const closePanel = app.panel.getByRole('button', { name: t.panel.close, exact: true }).first();
      for (let i = 0; i < 3; i++) {
        if (first === 'family') {
          // «Ви» стоїть посеред ряду, тож звідси розсувається все дерево
          const mine = app.tree.locator('.cell:not(.mate) .tg[aria-expanded=true]').last(), key = await mine.getAttribute('aria-label'), same = app.tree.locator(`.tg[aria-label="${key}"]`).first();
          await time('згорнути братів і сестер', same, (n) => document.querySelectorAll('.main').length < n, await cards(page));
          await time('розгорнути братів і сестер', same, (n) => document.querySelectorAll('.main').length > n, await cards(page));
          await app.tree.locator('.cell.root .main').click();
          await closePanel.click();
          await app.still();
        } else {
          await time('розгорнути братів і сестер', sibs, () => !!document.querySelector('.foot .tg[aria-expanded=true]'));
          await time('згорнути братів і сестер', sibs, () => !document.querySelector('.foot .tg[aria-expanded=true]'));
        }
        await time('згорнути предків', folds.first(), (n) => document.querySelectorAll('.main').length < n, await cards(page));
        await time('розгорнути предків', app.tree.locator('.more.closed,.tg.up[aria-expanded=false]').first(), (n) => document.querySelectorAll('.main').length > n, await cards(page));
        await time('натиснути людину', app.tree.locator('.main').nth(1), () => !!document.querySelector('.panel'));
        await time('відкрити «Кого додати?»', app.panel.getByRole('button', { name: t.panel.add, exact: true }), () => !!document.querySelector('.adds'));
        await time('відкрити форму', app.panel.getByRole('group', { name: t.panel.addWho, exact: true }).getByRole('button', { name: t.add.sibling, exact: true }), () => !!document.querySelector('dialog[open]'));
        await app.fill(app.page.getByRole('dialog'), { sex: 'Брат', given: `Новий${i}` });
        await time('зберегти нового родича', page.getByRole('dialog').getByRole('button', { name: t.form.save, exact: true }), () => !document.querySelector('dialog[open]'));
        await time('повернути як було', app.toast.getByRole('button', { name: t.tree.undo, exact: true }), () => /Скасовано/.test(document.querySelector('.toast')?.textContent ?? ''));
        await app.still();
        await time('закрити панель', closePanel, () => !document.querySelector('.panel'));
        // Після повернення картка першого предка могла лишити братів розгорнутими
        while (first !== 'family' && await app.tree.locator('.foot .tg[aria-expanded=true]').count()) await app.tree.locator('.foot .tg[aria-expanded=true]').first().click();
        await app.still();
      }
      for (const [what, all] of Object.entries(spent)) quick(what, all);
    });
  });
}

test('E01-REQ-13 — вимірювач справжній: навмисну затримку в пів секунди помічає', async ({ app, page }) => {
  await app.example();
  await page.evaluate(() => addEventListener('click', () => { const end = performance.now() + 500; while (performance.now() < end); }, { capture: true }));
  const r = await respond(page, app.tree.locator('.main').first(), () => !!document.querySelector('.panel'));
  expect(r.ms).toBeGreaterThan(LIMIT);
  expect(r.inp).toBeGreaterThan(LIMIT);
});
