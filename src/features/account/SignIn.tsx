// Inloggen (alleen nodig voor groepen): met een e-maillink of met Google. Geen wachtwoorden.
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { useTitle } from '../../app/useTitle';
import {
  account, inviteGroupName, joinGroup, rememberReturn, signInWithEmail, signInWithGoogle, signOut, startAccount, takeReturn,
} from '../../data/remote/account';
import { Button, Loading } from '../../ui/components';
import { useAccountError } from './Owner';

export default function SignIn() {
  const t = useMessages();
  const a = t.account;
  useTitle(a.title);
  const [params] = useSearchParams();
  const { status, user } = account.use();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const message = useAccountError();

  // ?terug=/pad: daarheen na het inloggen (alleen paden binnen de site).
  useEffect(() => {
    const back = params.get('terug');
    if (back) rememberReturn(back);
  }, [params]);

  const run = async (task: () => Promise<void>) => {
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
    const address = email.trim();
    if (!address) return;
    void run(async () => {
      await signInWithEmail(address);
      setSent(address);
    });
  };

  return (
    <div className="page narrow">
      <div className="page-head">
        <h1>{a.title}</h1>
        <p className="muted">{a.lead}</p>
      </div>
      {status === 'in' && user ? (
        <section className="card">
          <p>{a.signedInAs(user.email ?? '')}</p>
          <div className="row">
            <Button to="/mijn">{a.toMine}</Button>
            <Button variant="ghost" disabled={busy} onClick={() => void run(signOut)}>{a.signOut}</Button>
          </div>
        </section>
      ) : (
        <section className="card signin">
          <form className="signin-form" onSubmit={submit}>
            <label className="field">
              <span>{a.email}</span>
              <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <Button type="submit" disabled={busy}>{a.sendLink}</Button>
          </form>
          <p className="muted small">{a.noPassword}</p>
          <p className="small" role="status">{sent ? a.linkSent(sent) : ''}</p>
          <p className="muted small signin-or">{a.orGoogle}</p>
          <div><Button variant="secondary" disabled={busy} onClick={() => void run(signInWithGoogle)}>{a.google}</Button></div>
          {error && <p className="error" role="alert">{error}</p>}
          <p className="muted small">{a.privacy}</p>
        </section>
      )}
    </div>
  );
}

/** /auth/terug: hier komt de inloglink of Google uit; de sessie wordt opgezet en je gaat verder. */
export function AuthReturn() {
  const t = useMessages();
  const a = t.account;
  useTitle(a.title);
  const navigate = useNavigate();
  const { status } = account.use();
  const [failed, setFailed] = useState(() => /error/.test(window.location.search + window.location.hash));

  useEffect(() => {
    if (failed) return;
    void startAccount(true);
    const timer = setTimeout(() => setFailed(true), 15_000);
    return () => clearTimeout(timer);
  }, [failed]);

  useEffect(() => {
    if (status === 'in') navigate(takeReturn() ?? '/mijn', { replace: true });
  }, [status, navigate]);

  return (
    <div className="page narrow">
      <h1>{a.title}</h1>
      {failed && status !== 'in' ? (
        <>
          <p>{a.returnFailed}</p>
          <p><Link to="/inloggen">{a.signIn}</Link></p>
        </>
      ) : (
        <div role="status"><p className="muted">{a.returning}</p><Loading lines={2} /></div>
      )}
    </div>
  );
}

/** /groep/:code — lid worden van een groep via een uitnodigingslink. */
export function JoinGroup() {
  const t = useMessages();
  const a = t.account;
  useTitle(a.joinTitle);
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const { status } = account.use();
  const group = useAsync(`uitnodiging:${code}`, () => inviteGroupName(code));
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const message = useAccountError();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    joinGroup(code, name.trim()).then(() => navigate('/mijn#groepen'), (err) => {
      setError(message(err));
      setBusy(false);
    });
  };

  return (
    <div className="page narrow">
      <h1>{a.joinTitle}</h1>
      {group.loading ? <Loading lines={2} />
        : group.error || !group.data ? <p>{a.joinInvalid}</p> : (
          <section className="card">
            <p>{a.joinOf(group.data)}</p>
            {status !== 'in' ? (
              <>
                <p className="muted small">{a.joinSignIn}</p>
                <div><Button onClick={() => { rememberReturn(`/groep/${code}`); navigate('/inloggen'); }}>{a.signIn}</Button></div>
              </>
            ) : (
              <form className="inline-form" onSubmit={submit}>
                <label className="field">
                  <span>{a.yourName}</span>
                  <input className="input" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <Button type="submit" disabled={busy}>{a.join}</Button>
              </form>
            )}
            {error && <p className="error" role="alert">{error}</p>}
          </section>
        )}
    </div>
  );
}
