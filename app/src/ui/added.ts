import { useEffect, useState } from 'react';
import { authorsOf, type Added } from '../data/cloud';
import { isLocal } from '../data/repository';
import type { Id } from '../core/types';
import { useCtx } from './kit';

/** Відповідь сервера й люди, які тоді були в дереві: про них удруге не питаємо. */
let book: { slot: string; known: Set<Id>; by: Record<Id, Added> } | null = null;
/** Хто й коли додав людину до спільного дерева. Без name — ви самі; undefined — своє дерево або людина була в завантаженому файлі. */
export function useAdded(id: Id): { name?: string; at: string } | undefined {
  const { o } = useCtx(), { slot } = o, [, again] = useState(0);
  useEffect(() => {
    if (isLocal(slot) || (book?.slot === slot && book.known.has(id))) return;
    let here = true;
    const known = new Set(Object.keys(o.tree.persons));
    authorsOf(slot).then((by) => { book = { slot, known, by }; if (here) again((n) => n + 1); }, () => { /* без зв'язку рядка просто немає */ });
    return () => { here = false; };
  }, [slot, id]);
  if (isLocal(slot)) return undefined;
  const a = book?.slot === slot ? book.by[id] : undefined;
  if (a) return { at: a.at, ...(a.me ? {} : { name: a.name }) };
  // Щойно додане ще могло не дійти до сервера
  const mine = o.undo.find((cs) => cs.ops.some((x) => x.table === 'persons' && x.id === id && !x.before && x.after));
  return mine && { at: mine.at };
}
