import { bring, DESK, expect, PHONE, t, tap, test, type Page } from './app';
import { VIEWS } from './views';

const SIZES = { 320: { width: 320, height: 640 }, 390: PHONE, 768: { width: 768, height: 1024 }, 1300: DESK } as const;

/** Де прокручування вбік дозволене за задумом: схема, шлях, вкладки, позначки типів, збільшений скан. */
const SIDEWAYS = '.scroll,.top2,.tools,.way,.tabs,.chips,.pan';
/**
 * Сторінка не прокручується вбік, жодна прокрутна частина теж, і нічого не вилазить за край екрана.
 * overflow: hidden на body сховав би такий виліт від простої перевірки ширини сторінки, тож дивимося на самі елементи.
 */
const sideways = (page: Page) => page.evaluate((allowed) => {
  const bad: string[] = [], w = innerWidth;
  const name = (e: Element) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} «${(e.textContent ?? '').trim().slice(0, 40)}»`;
  if (document.documentElement.scrollWidth > w) bad.push(`сторінка ширша за екран: ${document.documentElement.scrollWidth} px`);
  const layer = document.querySelector('dialog[open]') ?? document.body;
  for (const e of layer.querySelectorAll<HTMLElement>('*')) {
    const s = getComputedStyle(e);
    if (e.closest('.vh') || s.visibility === 'hidden') continue;
    if (/auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 && !e.closest(allowed)) bad.push(`прокручується вбік: ${name(e)} ${e.scrollWidth} > ${e.clientWidth}`);
    if (!e.matches('button,input,select,textarea,a,h1,h2,h3,p,summary,label,dd,dt') || e.closest(allowed)) continue;
    const r = e.getBoundingClientRect();
    if (r.width && r.height && (r.left < -1 || r.right > w + 1)) bad.push(`за краєм екрана: ${name(e)} ${Math.round(r.left)}…${Math.round(r.right)}`);
  }
  return bad;
}, SIDEWAYS);
/** Кожну кнопку й поле верхнього шару можна докрутити так, щоб її центр ніщо не закривало. */
const covered = (page: Page) => page.evaluate(() => {
  const bad: string[] = [];
  // До 999 px панель за задумом лежить поверх дерева, список пошуку — завжди: під ними перевіряти нічого, їх можна закрити
  const panel = innerWidth < 1000 ? document.querySelector('.panel') : null;
  const layer = document.querySelector('dialog[open]') ?? document.querySelector('.res')?.parentElement ?? panel ?? document.body;
  for (const e of layer.querySelectorAll<HTMLElement>('button,input,select,textarea,summary')) {
    if (e.closest('.scroll,.shade,[aria-hidden=true]') || e.matches(':disabled,.shade') || !e.checkVisibility({ visibilityProperty: true })) continue;
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    if (!top || !(e.contains(top) || top.contains(e) || e.closest('label')?.contains(top))) bad.push(`${e.tagName.toLowerCase()} «${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 50)}» закрито: ${top ? `${top.tagName.toLowerCase()}.${top.className}` : 'за екраном'}`);
  }
  return bad;
});

for (const [px, size] of Object.entries(SIZES)) {
  test.describe(`${px} px`, () => {
    test.use({ viewport: size, contextOptions: { reducedMotion: 'reduce' } });
    for (const [name, open] of Object.entries(VIEWS)) {
      test(`E01-REQ-12 — ${name}: без прокручування вбік, усі кнопки доступні (${px} px)`, async ({ app, page }) => {
        await open(app);
        await app.still();
        expect(await sideways(page)).toEqual([]);
        // Повідомлення зникає саме, його окремо перевіряє тест нижче
        await page.addStyleTag({ content: '.toast{display:none}' });
        expect(await covered(page)).toEqual([]);
      });
    }
  });
}

/** Що з важливого закриває повідомлення просто зараз. Те, що й без нього під аркушем чи затемненням, не рахуємо. */
const underToast = (page: Page, what: string) => page.evaluate((sel) => {
  const toast = document.querySelector<HTMLElement>('.toast')!, n = toast.firstElementChild!.getBoundingClientRect();
  return [...document.querySelectorAll<HTMLElement>(sel)].flatMap((e) => {
    const r = e.getBoundingClientRect(), l = Math.max(r.left, n.left), t = Math.max(r.top, n.top), w = Math.min(r.right, n.right) - l, h = Math.min(r.bottom, n.bottom) - t;
    if (!r.width || w <= 1 || h <= 1) return [];
    toast.style.visibility = 'hidden';
    const under = document.elementFromPoint(l + w / 2, t + h / 2);
    toast.style.visibility = '';
    return under && (e.contains(under) || under.contains(e)) && !under.matches('.shade') ? [`«${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40)}» закрито на ${Math.round(w)} × ${Math.round(h)} px`] : [];
  });
}, what);
const IMPORTANT = '.panel button, .panel [role=tab], .zoom button, .tools button, .hist button, .hd nav button';
const NAMES = { 'коротким іменем': { given: 'Ніна' }, 'довгим іменем': { given: 'Олександра-Анастасія', surname: 'Нечуй-Левицька-Квітка' } };

for (const [px, size] of Object.entries(SIZES)) for (const [how, who] of Object.entries(NAMES)) {
  test(`E01-REQ-12 — повідомлення з ${how} не закриває кнопок панелі, масштабу й розділів (${px} px)`, async ({ app, page }) => {
    await page.setViewportSize(size);
    await app.example();
    await app.addTo('Олена Андріївна', t.add.sibling, { sex: 'Сестра', ...who });
    await expect(app.toast).toContainText('Додано');
    await app.still();
    const n = (await app.toast.boundingBox())!;
    expect(n.x, 'саме повідомлення не вилазить за край').toBeGreaterThanOrEqual(0);
    expect(n.x + n.width).toBeLessThanOrEqual(size.width);
    await expect(app.toast.getByRole('button', { name: t.tree.undo, exact: true })).toBeInViewport({ ratio: 1 });
    expect(await underToast(page, IMPORTANT)).toEqual([]);
  });
}
for (const px of ['320', '390'] as const) {
  test(`E01-REQ-12 — без панелі повідомлення не закриває кнопок над деревом і розділів (${px} px)`, async ({ app, page }) => {
    await page.setViewportSize(SIZES[px]);
    await app.own();
    await app.tree.getByRole('button', { name: t.tree.yours.father, exact: true }).click();
    const d = app.dialog(t.form.yours.father);
    await app.fill(d, { given: 'Іван' });
    await app.save(d);
    await expect(app.toast).toContainText('Додано');
    await app.still();
    test.info().annotations.push({ type: 'під повідомленням у шапці', description: (await underToast(page, '.hd > button, .hd input')).join('; ') || 'нічого' });
    expect(await underToast(page, `${IMPORTANT}, .steps .main, .cell.root .main`)).toEqual([]);
  });
}

test('E01-REQ-12 — нижня смуга розділів не ховає останньої картки (390 px)', async ({ app, page }) => {
  await page.setViewportSize(PHONE);
  await app.example();
  const last = app.tree.getByRole('button').last();
  await last.scrollIntoViewIfNeeded();
  const b = (await last.boundingBox())!;
  expect(b.y + b.height).toBeLessThanOrEqual((await page.getByRole('navigation', { name: t.nav.label }).boundingBox())!.y);
  await tap(last);
});

test.describe('список на телефоні', () => {
  test.use({ first: 'list' });
  test('E01-REQ-12 — поворот телефона лишає людину, розгорнуте й панель (V-12)', async ({ app, page }) => {
    await page.setViewportSize(PHONE);
    await app.example();
    await bring(app, 'iryna');
    await app.cardOf('Ірина Василівна').getByRole('button', { name: '2 сестри, 1 брат', exact: true }).click();
    await app.open('Оксана Василівна');
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(app.panelOf('Бойко Оксана Василівна')).toBeVisible();
    await expect(app.person('Оксана Василівна')).toBeVisible();
    await app.still();
    await expect(app.person('Оксана Василівна'), 'вибрану людину видно на екрані').toBeInViewport();
  });
});

for (const [px, size] of [['768', SIZES['768']], ['1300', DESK]] as const) {
  test(`E01-REQ-04 — сторінку оновлено з відкритою панеллю: картку видно, панель її не закриває (${px} px)`, async ({ app, page }) => {
    await page.setViewportSize(size);
    await app.example();
    await app.open('Петро Іванович');
    await page.reload();
    await expect(app.panel).toBeVisible();
    await expect.poll(async () => {
      const c = (await app.byId('petro').boundingBox())!, n = (await app.panel.boundingBox())!, v = (await page.locator('.scheme').first().boundingBox())!;
      return c.x + c.width <= n.x && c.x >= v.x && c.y >= v.y && c.y + c.height <= v.y + v.height;
    }).toBe(true);
  });
}
