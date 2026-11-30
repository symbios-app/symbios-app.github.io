import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { Button, Segmented } from '../ui/components';
import { useMessages, usePreferences, type Theme } from './preferences';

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
    </div>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  const t = useMessages();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  const previous = useRef(pathname);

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

