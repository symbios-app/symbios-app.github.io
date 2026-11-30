import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { Button, Segmented } from '../ui/components';
import { useMessages, usePreferences, type Theme } from './preferences';
import { account, startAccount } from '../data/remote/account';

function Settings() {
  const t = useMessages();
  const { lang, setLang, theme, setTheme } = usePreferences();
  return (
    <div className="settings">
      <Segmented
        label={t.app.language}
        value={lang}
        onChange={setLang}
        options={[{ value: 'nl', label: 'NL', title: 'Nederlands' }, { value: 'en', label: 'EN', title: 'English' }]}
      />
      <label>
        <span className="visually-hidden">{t.app.theme}</span>
        <select className="select" value={theme} onChange={(e) => setTheme(e.target.value as Theme)} title={t.app.theme}>
          <option value="system">{t.app.themeSystem}</option>
          <option value="light">{t.app.themeLight}</option>
          <option value="dark">{t.app.themeDark}</option>
        </select>
      </label>
      <AccountLink />
      <Link className="button button-ghost settings-link" to="/instellingen" aria-label={t.settings.open} title={t.settings.open}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.5 7.5 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 1.7-1l2.4 1 2-3.4Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
      </Link>
    </div>
  );
}

/** Inloggen is optioneel (alleen voor groepen); met account gaat de link naar Mijn Symbios. */
function AccountLink() {
  const t = useMessages();
  const { status } = account.use();
  return status === 'in'
    ? <Link className="button button-ghost" to="/mijn#account">{t.account.account}</Link>
    : <Link className="button button-ghost" to="/inloggen">{t.account.signIn}</Link>;
}

export default function Layout({ children }: { children: ReactNode }) {
  const t = useMessages();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  const previous = useRef(pathname);

  // Een bestaande sessie oppakken; zonder sessie wordt er niets geladen.
  useEffect(() => { void startAccount(); }, []);

  // Na navigeren: menu dicht, bovenaan beginnen en de focus op de inhoud (ook voor schermlezers).
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    setOpen(false);
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  const links = [
    ['/gebieden', t.nav.areas],
    ['/vergelijken', t.nav.compare],
    ['/mijn', t.nav.mine],
    ['/methodologie', t.nav.methodology],
    ['/developers', t.nav.developers],
  ] as const;

  return (
    <>
      <a className="skip" href="#inhoud">{t.app.skip}</a>
      <header className="header">
        <div className="container header-bar">
          <Link className="brand" to="/">
            <img src="/favicon.svg" alt="" />
            {t.app.name}
          </Link>
          <Button
            variant="secondary"
            className="menu-toggle"
            aria-expanded={open}
            aria-controls="menu"
            onClick={() => setOpen(!open)}
          >
            {t.app.menu}
          </Button>
          <div id="menu" className={`header-panel${open ? ' open' : ''}`}>
            <nav className="nav" aria-label={t.app.mainNav}>
              {links.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
            </nav>
            <Settings />
          </div>
        </div>
      </header>
      <main id="inhoud" className="main" ref={main} tabIndex={-1}>
        <div className="container">{children}</div>
      </main>
      <footer className="footer">
        <div className="container">
          <p>{t.app.footer}</p>
          <p>{t.app.footerSources}</p>
        </div>
      </footer>
    </>
  );
}

