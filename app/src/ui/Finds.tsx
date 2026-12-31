import { useState } from 'react';
import { ConflictError, decide, isStale, rival } from '../core/changes';
import { reconsider } from '../core/reconsider';
import { face, pendingItems } from '../core/tree';
import type { Proposal, ProposalItem } from '../core/types';
import { act, t } from '../i18n';
import { dated, named, Picture, sourceOf, useAct, useCtx, useKin } from './kit';
import { go, openLayer, openPerson } from './route';

const meaning = (i: ProposalItem) => [dated(i), i.place, i.name && named(i.name), i.text].filter(Boolean).join(', ');

function Item({ p, i }: { p: Proposal; i: ProposalItem }) {
  const { o, say } = useCtx();
  const { commit } = useAct();
  const words = useKin();
  const [ask, setAsk] = useState(false);
  const m = o.tree.materials[p.material]!, f = face(o.ix, i.person), other = i.state === 'pending' ? rival(o.ix, i) : undefined;
  const put = (state: 'accepted' | 'rejected', main = true) => {
    commit(decide(o.tree, p.id, i.id, state, act(state, i.kind, named(f.name)), main), i.person);
    setAsk(false);
  };
  const rethink = () => {
    try { commit(reconsider(o.tree, o.undo, p.id, i.id, act('rethink')), i.person); } catch (e) { if (e instanceof ConflictError) say(t.done.conflict); else throw e; }
  };
  return (
    <li className={`fact ${i.state}`}>
      {i.region && <button className="crop" onClick={() => openLayer({ m: m.id })}><span className="vh">{t.finds.whole}</span><span aria-hidden="true"><Picture m={m} region={i.region} crop /></span></button>}
      <div className="ft">
        <p className="mu"><q>{i.quote}</q></p>
        <p className="big"><b>{t.finds.kinds[i.kind]}:</b> {meaning(i)}</p>
        <p><button className="lnk" onClick={() => openPerson(i.person)}>{named(f.name)}</button> <span className="mu">{words(i.person).toLowerCase()}</span></p>
        {i.sure !== 'high' && <p className="warn">{t.finds.unsure}</p>}
        {isStale(o.ix, i) && <p className="warn">{t.finds.stale}</p>}
        {i.state !== 'pending' ? <p className="said">{i.state === 'accepted' ? `✓ ${t.finds.yesDone}` : `× ${t.finds.noDone}`} {o.can.edit && <button className="lnk" onClick={rethink}>{t.panel.rethink}</button>}</p>
          : !o.can.edit ? <p className="mu">{t.mats.unchecked}</p> : ask && other ? (
            <div className="which" role="group" aria-label={t.finds.which}>
              <p><b>{t.finds.which}</b></p>
              <button className="btn" onClick={() => put('accepted', true)}>{t.finds.fromRecord(meaning(i))}</button>
              <button className="btn" onClick={() => put('accepted', false)}>{t.finds.fromTree(`${[dated(other), other.place].filter(Boolean).join(', ')}${sourceOf(other) ? ` (${sourceOf(other)})` : ''}`)}</button>
              <button className="btn quiet" onClick={() => put('accepted', false)}>{t.finds.dontKnow}</button>
            </div>
          ) : (
            <div className="acts">
              <button className="btn pri" onClick={() => (other ? setAsk(true) : put('accepted'))}>{t.finds.yes}</button>
              <button className="btn" onClick={() => put('rejected')}>{t.finds.no}</button>
            </div>
          )}
      </div>
    </li>
  );
}

export function Finds({ onExample }: { onExample: () => void }) {
  const { o } = useCtx();
  const list = Object.values(o.tree.proposals);
  if (!list.length) return (
    <div className="in empty"><h2>{t.finds.empty}</h2><p>{t.finds.emptyWhy}</p>{o.slot === 'own' && <button className="btn" onClick={onExample}>{t.finds.example}</button>}</div>
  );
  return (
    <div className="in"><h2 className="vh">{t.finds.title}</h2>
      {list.map((p) => {
        const left = pendingItems(p);
        return (
          <article className="find" key={p.id}>
            <header><h3>{p.title}</h3>{o.slot === 'example' && <p className="mu">{t.finds.prepared}</p>}</header>
            <details><summary>{t.finds.why}</summary><p>{p.why}</p></details>
            {!left && <div className="acts"><button className="btn" onClick={() => { go({ slot: o.slot, view: 'tree' }); openPerson(p.items[0]!.person, 'tree'); }}>{t.tree.showHere}</button></div>}
            <ul>{p.items.map((i) => <Item key={i.id} p={p} i={i} />)}</ul>
          </article>
        );
      })}
    </div>
  );
}
