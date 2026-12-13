// Inloggen (alleen nodig voor groepen): met een e-maillink of met Google. Geen wachtwoorden.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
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
  const [withEmail, setWithEmail] = useState(false);
  const emailForm = useId();
  const emailInput = useRef<HTMLInputElement>(null);
  const message = useAccountError();

  // Na "Log in met e-mail" meteen in het veld typen.
  useEffect(() => { if (withEmail) emailInput.current?.focus(); }, [withEmail]);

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
          <p className="signin-title">{a.chooseHow}</p>
          {/* Onder elkaar, even breed, met het teken van de dienst ervoor (zoals de bekende inlogschermen). */}
          <div className="signin-options">
            <button type="button" className="signin-option" disabled={busy} onClick={() => void run(signInWithGoogle)}>
              <GoogleMark />
              <span>{a.google}</span>
            </button>
            <button type="button" className="signin-option" aria-expanded={withEmail} aria-controls={emailForm} onClick={() => setWithEmail((open) => !open)}>
              <svg className="signin-mark" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                <rect x="3" y="5.5" width="18" height="13" rx="2.2" /><path d="m3.8 7 8.2 6.2L20.2 7" strokeLinecap="round" />
              </svg>
              <span>{a.withEmail}</span>
            </button>
          </div>
          <form className="signin-form" id={emailForm} onSubmit={submit} hidden={!withEmail}>
            <label className="field">
              <span>{a.email}</span>
              <input ref={emailInput} className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <Button type="submit" disabled={busy}>{a.sendLink}</Button>
            <p className="muted small">{a.noPassword}</p>
          </form>
          <p className="small" role="status">{sent ? a.linkSent(sent) : ''}</p>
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

/** Het "G"-teken van Google, zoals Google het voor inlogknoppen voorschrijft (vier kleuren, niet aanpassen). */
function GoogleMark() {
  return (
    <svg className="signin-mark" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A11.9 11.9 0 0 1 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}
