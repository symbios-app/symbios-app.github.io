// Mijn Symbios: account, overzetten uit deze browser, en groepen (maken, uitnodigen, verlaten, opheffen).
import { useState, type FormEvent } from 'react';
import { useMessages } from '../../app/preferences';
import { importLocal, localCounts } from '../../data/items';
import {
  account, createGroup, createInvite, deleteGroup, leaveGroup, removeMember, setDeveloper, signOut,
} from '../../data/remote/account';
import { Button } from '../../ui/components';
import { useAccountError } from './Owner';

/** Zonder account: een rustige uitnodiging. Met account: wie, uitloggen, ontwikkelaar, en overzetten uit de browser. */
export function AccountCard() {
  const t = useMessages();
  const a = t.account;
  const { status, user, admin, developer } = account.use();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const message = useAccountError();
  const counts = localCounts();
  const local = counts.follows + counts.thresholds + counts.measures;

  if (status !== 'in' || !user) {
    return (
      <section className="section card" aria-labelledby="account">
        <h2 id="account" className="card-title">{a.account}</h2>
        <p className="muted small">{a.lead}</p>
        <div><Button variant="secondary" to="/inloggen">{a.signIn}</Button></div>
      </section>
    );
  }
  const run = async (task: () => Promise<void>, after?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await task();
      after?.();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="section card" aria-labelledby="account">
      <h2 id="account" className="card-title">{a.account}</h2>
      <div className="row">
        <p>{a.signedInAs(user.email ?? '')}</p>
        <Button variant="ghost" disabled={busy} onClick={() => void run(signOut)}>{a.signOut}</Button>
      </div>
      {/* Beheerders zien de pagina altijd. */}
      {!admin && (
        <label className="check">
          <input type="checkbox" checked={developer} disabled={busy} onChange={(e) => { const on = e.target.checked; void run(() => setDeveloper(on)); }} />
          {a.developer}
        </label>
      )}
      {local > 0 && (
        <div className="notice">
          <p><strong>{a.importTitle}</strong></p>
          <p className="small">{a.importText(counts.follows, counts.thresholds, counts.measures)}</p>
          <div><Button disabled={busy} onClick={() => void run(importLocal, () => setDone(true))}>{a.importButton}</Button></div>
        </div>
      )}
      <p className="small" role="status">{done && local === 0 ? a.importDone : ''}</p>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

export default function Groups() {
  const t = useMessages();
  const a = t.account;
  const { status, user, groups } = account.use();
  const [name, setName] = useState('');
  const [me, setMe] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [links, setLinks] = useState<Record<string, { url: string; copied: boolean }>>({});
  const message = useAccountError();
  if (status !== 'in' || !user) return null;

  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !me.trim()) return;
    void run(async () => {
      await createGroup(name.trim(), me.trim());
      setName('');
    });
  };
  const invite = (groupId: string) => run(async () => {
    const url = `${window.location.origin}/groep/${encodeURIComponent(await createInvite(groupId))}`;
    let copied = false;
    try {
      await navigator.clipboard?.writeText(url);
      copied = !!navigator.clipboard;
    } catch {
      copied = false;
    }
    setLinks((current) => ({ ...current, [groupId]: { url, copied } }));
  });

  return (
    <section className="section" aria-labelledby="groepen-kop" id="groepen">
      <h2 id="groepen-kop">{a.groups}</h2>
      <p className="muted">{a.groupsLead}</p>
      {error && <p className="error" role="alert">{error}</p>}
      {groups.length === 0 ? <p className="muted">{a.noGroups}</p> : (
        <ul className="groups">
          {groups.map((g) => (
            <li key={g.id} className="card">
              <h3 className="card-title">{g.name}</h3>
              <p className="muted small">{a.members(g.members.length)}</p>
              <ul className="members">
                {g.members.map((m) => (
                  <li key={m.userId}>
                    <span>{m.name}</span>
                    {m.role === 'owner' && <span className="tag">{a.ownerRole}</span>}
                    {g.role === 'owner' && m.userId !== user.id && (
                      <Button variant="ghost" aria-label={a.remove(m.name)} disabled={busy} onClick={() => void run(() => removeMember(g.id, m.userId))}>×</Button>
                    )}
                  </li>
                ))}
              </ul>
              <div className="row">
                <Button variant="secondary" disabled={busy} onClick={() => void invite(g.id)}>{a.invite}</Button>
                <Button variant="ghost" disabled={busy} onClick={() => { if (window.confirm(a.confirmLeave(g.name))) void run(() => leaveGroup(g.id)); }}>{a.leave}</Button>
                {g.role === 'owner' && (
                  <Button variant="ghost" disabled={busy} onClick={() => { if (window.confirm(a.confirmDelete(g.name))) void run(() => deleteGroup(g.id)); }}>{a.deleteGroup}</Button>
                )}
              </div>
              {links[g.id] && (
                <>
                  <label className="field">
                    <span>{a.inviteLink}</span>
                    <input className="input" readOnly value={links[g.id].url} onFocus={(e) => e.target.select()} />
                  </label>
                  <p className="muted small" role="status">{links[g.id].copied ? a.inviteReady : a.inviteValid}</p>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="card inline-form" onSubmit={submit} aria-label={a.newGroup}>
        <label className="field">
          <span>{a.groupName}</span>
          <input className="input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>{a.yourName}</span>
          <input className="input" required maxLength={40} value={me} onChange={(e) => setMe(e.target.value)} />
        </label>
        <Button type="submit" disabled={busy}>{a.create}</Button>
      </form>
    </section>
  );
}
