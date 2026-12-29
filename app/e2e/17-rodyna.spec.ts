import { sampleTree } from '../src/data/sample';
import { expect, PHONE, t, test, type App } from './app';
import { family, PASS } from './family';

async function enter(app: App, who = /./) {
  const { page } = app;
  await page.getByLabel(t.gate.password, { exact: true }).fill(PASS);
  await page.getByRole('button', { name: t.gate.enter, exact: true }).click();
  await app.dialog(t.menu.which).getByRole('listitem').getByRole('button', { name: who }).first().click();
  await expect(app.dialog(t.menu.which)).toBeHidden();
  await app.ready();
}
const kinOf = (app: App, id: string) => app.byId(id).locator('.kin');

for (const [name, size] of [['комп’ютер', null], ['телефон', PHONE]] as const) test.describe(name, () => {
  if (size) test.use({ viewport: size });

  test('без пароля родини не видно, хибний пароль не пускає', async ({ app, page }) => {
    await family(page);
    await expect(page.getByLabel(t.gate.password, { exact: true })).toBeFocused();
    await expect(page.getByRole('button', { name: t.start.example, exact: true })).toHaveCount(0);
    expect(await page.content()).not.toContain('Гнатюк');
    await page.getByLabel(t.gate.password, { exact: true }).fill('вишня');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toHaveText(t.gate.wrong);
    await expect(app.tree).toHaveCount(0);
  });

  test('кожен бачить дерево від себе, і це лишається після перезавантаження', async ({ app, page }) => {
    await family(page);
    const tree = sampleTree('uk'), mother = Object.values(tree.links).find((l) => l.child === tree.me && l.parent && tree.persons[l.parent]!.sex === 'f')!.parent!;
    const c = Object.values(tree.claims).find((x) => x.subject === mother && x.kind === 'name')!;
    await enter(app, new RegExp(`${c.name!.given}.*${c.name!.patronymic}`));
    await expect(kinOf(app, mother)).toHaveText(t.you);
    await expect(page.getByRole('navigation', { name: t.nav.label }).getByRole('button')).toHaveCount(2);
    await page.reload();
    await app.ready();
    await expect(kinOf(app, mother)).toHaveText(t.you);
    await expect(page.getByLabel(t.gate.password, { exact: true })).toHaveCount(0);
  });

  test('після своєї зміни її можна надіслати, а початкове дерево повернути', async ({ app, page }) => {
    await family(page);
    await enter(app);
    await expect(page.getByText(t.gate.mine)).toHaveCount(0);
    await app.tree.getByRole('button').first().click();
    const d = await app.add(t.add.child);
    await app.fill(d, { given: 'Зірка' });
    await app.save(d);
    await expect(page.getByText(t.gate.mine)).toBeVisible();
    // На телефоні картка закриває верх сторінки, спершу її закривають
    await app.panel.getByRole('button', { name: t.panel.close, exact: true }).click();
    await page.evaluate(() => { Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }); });
    const file = page.waitForEvent('download');
    await page.getByRole('button', { name: t.gate.send, exact: true }).click();
    expect((await file).suggestedFilename()).toMatch(/^rodovid-.*\.json$/);

    await page.getByRole('button', { name: t.menu.open, exact: true }).click();
    await page.getByRole('button', { name: t.gate.reset, exact: true }).click();
    await page.getByRole('button', { name: t.gate.reset, exact: true }).last().click();
    await enter(app);
    await expect(app.person('Зірка')).toHaveCount(0);
    await expect(page.getByText(t.gate.mine)).toHaveCount(0);
  });
});
