// De pagina's voor ontwikkelaars: alleen voor beheerders en wie in het account heeft aangezet ontwikkelaar te zijn
// (docs/decisions/030-developers-alleen-voor-ontwikkelaars.md). Dit verbergt alleen; er staat niets geheims op.
import type { ReactNode } from 'react';
import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { account, seesDeveloperPages } from '../../data/remote/account';
import { Button, EmptyState, Loading } from '../../ui/components';

export function DeveloperPage({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  const t = useMessages();
  const state = account.use();
  useTitle(title);
  const open = seesDeveloperPages(state);
  let body: ReactNode = children;
  if (!open && state.status === 'loading') body = <Loading />;
  else if (!open && state.status !== 'in') {
    body = <EmptyState level={2} title={t.developers.only} action={<Button to="/inloggen">{t.account.signIn}</Button>}>{t.developers.signIn}</EmptyState>;
  } else if (!open) {
    body = <EmptyState level={2} title={t.developers.only} action={<Button to="/mijn">{t.account.toMine}</Button>}>{t.developers.turnOn}</EmptyState>;
  }
  return (
    <div className="page">
      <div className="page-head">
        <h1>{title}</h1>
        {open && <p className="muted">{lead}</p>}
      </div>
      {body}
    </div>
  );
}
