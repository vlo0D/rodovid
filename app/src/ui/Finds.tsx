import { useState } from 'react';
import { ConflictError, decide, isStale, rival } from '../core/changes';
import { reconsider } from '../core/reconsider';
import { face, pendingItems } from '../core/tree';
import type { Proposal, ProposalItem } from '../core/types';
import { act, t } from '../i18n';
import { dated, named, Picture, sourceOf, useAct, useCtx, useKin } from './kit';
import { Actions, Alert, Button, Empty, Hint, More, Note } from './parts';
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
        <Hint><q>{i.quote}</q></Hint>
        <p className="claim"><b>{t.finds.kinds[i.kind]}:</b> {meaning(i)}</p>
        <p><Button kind="text" onClick={() => openPerson(i.person)}>{named(f.name)}</Button> {words(i.person).toLowerCase()}</p>
        {i.sure !== 'high' && <Alert quiet>{t.finds.unsure}</Alert>}
        {isStale(o.ix, i) && <Alert quiet>{t.finds.stale}</Alert>}
        {i.state !== 'pending' ? <p className="said">{i.state === 'accepted' ? `✓ ${t.finds.yesDone}` : `× ${t.finds.noDone}`} {o.can.edit && <Button kind="text" onClick={rethink}>{t.panel.rethink}</Button>}</p>
          : !o.can.edit ? <Hint>{t.mats.unchecked}</Hint> : ask && other ? (
            <Note label={t.finds.which}>
              <p><b>{t.finds.which}</b></p>
              <Actions col>
                <Button onClick={() => put('accepted', true)}>{t.finds.fromRecord(meaning(i))}</Button>
                <Button onClick={() => put('accepted', false)}>{t.finds.fromTree(`${[dated(other), other.place].filter(Boolean).join(', ')}${sourceOf(other) ? ` (${sourceOf(other)})` : ''}`)}</Button>
                <Button onClick={() => put('accepted', false)}>{t.finds.dontKnow}</Button>
              </Actions>
            </Note>
          ) : (
            <Actions>
              <Button kind="main" onClick={() => (other ? setAsk(true) : put('accepted'))}>{t.finds.yes}</Button>
              <Button onClick={() => put('rejected')}>{t.finds.no}</Button>
            </Actions>
          )}
      </div>
    </li>
  );
}

export function Finds({ onExample }: { onExample: () => void }) {
  const { o } = useCtx();
  const list = Object.values(o.tree.proposals);
  if (!list.length) return (
    <Empty title={t.finds.empty}><p>{t.finds.emptyWhy}</p>{o.slot === 'own' && <Button onClick={onExample}>{t.finds.example}</Button>}</Empty>
  );
  return (
    <div className="in"><h2 className="vh">{t.finds.title}</h2>
      {list.map((p) => {
        const left = pendingItems(p);
        return (
          <article className="find" key={p.id}>
            <header><h3>{p.title}</h3>{o.slot === 'example' && <Hint>{t.finds.prepared}</Hint>}</header>
            <More title={t.finds.why}><p>{p.why}</p></More>
            {!left && <Actions><Button onClick={() => { go({ slot: o.slot, view: 'tree' }); openPerson(p.items[0]!.person, 'tree'); }}>{t.tree.showHere}</Button></Actions>}
            <ul>{p.items.map((i) => <Item key={i.id} p={p} i={i} />)}</ul>
          </article>
        );
      })}
    </div>
  );
}
