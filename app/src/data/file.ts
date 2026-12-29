import { filesIn } from '../core/tree';
import type { Tree } from '../core/types';
import type { Slot, TreeRepository } from './repository';
import { BadTree, readTree } from './schema';

const toBase64 = async (b: Blob) => {
  const u = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return `data:${b.type};base64,${btoa(s)}`;
};
const fromBase64 = (d: string): Blob => {
  // Порожній знімок теж читається, а обірваний відхиляє atob
  const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,/.exec(d);
  if (!m) throw new BadTree('broken');
  let raw: string;
  try { raw = atob(d.slice(m[0].length)); } catch { throw new BadTree('broken'); }
  // Звичайний цикл: Uint8Array.from на знімку в 20 МБ зупиняє сторінку на кілька секунд
  const u = new Uint8Array(raw.length);
  for (let i = 0; i < u.length; i++) u[i] = raw.charCodeAt(i);
  return new Blob([u], { type: m[1] });
};
const stored = (t: Tree) => Object.values(t.materials).flatMap(filesIn);

export async function writeFile(tree: Tree, repo: TreeRepository, slot: Slot = 'own'): Promise<string> {
  const files: Record<string, string> = {};
  for (const k of stored(tree)) { const b = await repo.getFile(k, slot); if (b) files[k] = await toBase64(b); }
  return JSON.stringify({ format: 'rodovid', tree, files });
}
export async function readFile(text: string, repo: TreeRepository): Promise<Tree> {
  let raw: { format?: string; tree?: unknown; files?: Record<string, string> };
  try { raw = JSON.parse(text); } catch { throw new BadTree('broken'); }
  if (raw?.format !== 'rodovid') throw new BadTree('broken');
  const tree = readTree(raw.tree);
  // Спершу перевіряємо все, потім пишемо; знімки, яких дерево не згадує, не беремо
  const need = new Set(stored(tree)), blobs = Object.entries(raw.files ?? {}).filter(([k]) => need.has(k)).map(([k, v]) => [k, fromBase64(v)] as const);
  for (const [k, b] of blobs) await repo.putFile(k, b);
  return tree;
}
