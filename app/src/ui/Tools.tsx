import { useMemo } from 'react';
import { sibsFirst } from '../core/family';
import { sibsKey } from '../core/kinship';
import { face, mainParents, siblings } from '../core/tree';
import { t } from '../i18n';
import { Icon, short, useCtx } from './kit';
import { go, route } from './route';

/** Дерево знову від «Ви»; відкрита панель лишається, тож людина вертається туди, звідки пішла. */
export const home = () => { const r = route(); go({ slot: r.slot, view: 'tree', ...(r.p ? { p: r.p } : {}) }); };

/**
 * Рядок над деревом. Звичні дії — значком, дві неочевидні мають ще й слово.
 * Склад сталий у кожному вигляді: недоступне блідне, а не зникає.
 */
export function Tools({ wide }: { wide: boolean }) {
  const { o, ui } = useCtx();
  const line = useMemo(() => [...o.at.path].map(([id, p]) => [id, p.length - 1] as const), [o]);
  const ups = useMemo(() => line.filter(([id]) => mainParents(o.ix, id).length), [line]);
  const sibs = useMemo(() => line.filter(([id]) => siblings(o.ix, id).length).map(([id, g]) => [sibsKey(id), g] as const), [line]);
  const deep = ups.every(([id, g]) => ui.isOpen(id, g));
  const was = (g: number) => ui.look === 'family' && sibsFirst(g), spread = sibs.length > 0 && sibs.every(([k, g]) => ui.has(k, was(g)));
  // Усе й так видно від початку: розкривати нічого
  const flat = ups.every(([, g]) => ui.first(g)), name = face(o.ix, o.root).name, away = o.root !== o.tree.me;
  const Toggle = ({ icon, label, on, off, flip }: { icon: 'gens' | 'sibs'; label: string; on: boolean; off: boolean; flip: () => void }) => (
    <button className="tool" aria-pressed={on && !off} aria-disabled={off} onClick={off ? undefined : () => { ui.hold(); flip(); }}><Icon name={icon} />{label}</button>
  );
  return (
    <div className="tools" role="group" aria-label={t.tree.tools}>
      <div className="seg mode" role="group" aria-label={t.tree.look}>
        {(['family', 'scheme', 'list'] as const).map((k) => <button key={k} aria-pressed={ui.look === k} onClick={() => ui.setLook(k)}><Icon name={k} />{t.tree[k]}</button>)}
      </div>
      {Toggle({ icon: 'gens', label: wide ? t.tree.allGens : t.tree.shortGens, on: deep, off: flat && deep, flip: () => ui.openAll(deep ? null : ups.map(([id]) => id)) })}
      {Toggle({ icon: 'sibs', label: t.family.siblings, on: spread, off: !sibs.length, flip: () => ui.flipAll(sibs.map(([k]) => k), !spread || (sibs.every(([, g]) => was(g)) ? false : null)) })}
      {away
        ? <div className="away"><span>{t.tree.from([wide && name.surname, short(name)].filter(Boolean).join(' '))}</span><button className="btn pri" onClick={home}>‹ {t.tree.mine}</button></div>
        : <button className="tool me" title={t.tree.me} onClick={() => ui.reveal(o, o.tree.me)}><Icon name="me" />{t.tree.i}</button>}
    </div>
  );
}
