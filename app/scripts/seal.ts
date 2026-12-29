// Сторінка з деревом під паролем. Спершу npm run build:single, потім:
//   node scripts/seal.ts <дерево.json> <файл із паролем> <куди.html>
import { readFileSync, writeFileSync } from 'node:fs';
import { embed, seal } from '../src/data/share.ts';

const [tree, password, out] = process.argv.slice(2);
if (!tree || !password || !out) throw new Error('node scripts/seal.ts <дерево.json> <файл із паролем> <куди.html>');
const text = readFileSync(tree, 'utf8');
if (JSON.parse(text).format !== 'rodovid') throw new Error('це не файл родоводу');
const html = embed(readFileSync(new URL('../dist-single/index.html', import.meta.url), 'utf8'), await seal(text, readFileSync(password, 'utf8')));
if (!html.includes('id="sealed" data-id')) throw new Error('у сторінці немає </body>');
writeFileSync(out, html);
console.log(out, `${(html.length / 1e6).toFixed(1)} МБ`);
