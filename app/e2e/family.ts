import { sampleTree } from '../src/data/sample';
import { embed, seal } from '../src/data/share';
import type { Page } from './app';

export const PASS = 'вишня біля хати 47';
/** Та сама сторінка, але з прикладом родини, запечатаним усередині: так її збирає scripts/seal.ts. */
export async function family(page: Page) {
  const box = await seal(JSON.stringify({ format: 'rodovid', tree: { ...sampleTree('uk'), proposals: {} }, files: {} }), PASS);
  await page.route((u) => u.pathname === '/', async (r) => { const got = await r.fetch(); await r.fulfill({ response: got, body: embed(await got.text(), box) }); });
  await page.goto('/');
}
