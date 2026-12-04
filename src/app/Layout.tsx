import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { Segmented } from '../ui/components';
import { useMessages, usePreferences, type Theme } from './preferences';
import { account, startAccount } from '../data/remote/account';

/** Rechts in de kop: alleen account en instellingen, zoals de globale navigatie van apple.com. */
function Settings() {
  const t = useMessages();
  return (
    <div className="settings">
      <AccountLink />
      <Link className="button button-ghost settings-link" to="/instellingen" aria-label={t.settings.open} title={t.settings.open}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.5 7.5 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 1.7-1l2.4 1 2-3.4Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
      </Link>
    </div>
  );
}

/** Taal en thema staan in de voettekst (en in Instellingen). */
function Display() {
  const t = useMessages();
  const { lang, setLang, theme, setTheme } = usePreferences();
  return (
    <div className="footer-settings">
      <Segmented
        label={t.app.language}
        value={lang}
        onChange={setLang}
        options={[{ value: 'nl', label: 'NL', title: 'Nederlands' }, { value: 'en', label: 'EN', title: 'English' }]}
      />
      <label className="theme-pick">
        <span className="visually-hidden">{t.app.theme}</span>
        <select className="select select-small" value={theme} onChange={(e) => setTheme(e.target.value as Theme)} title={t.app.theme}>
          <option value="system">{t.app.themeSystem}</option>
          <option value="light">{t.app.themeLight}</option>
          <option value="dark">{t.app.themeDark}</option>
        </select>
      </label>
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

/** Pictogrammen voor de tabbalk op de telefoon (lijnen, gevuld als het tabblad gekozen is). */
const ICONS: Record<string, ReactNode> = {
  '/gebieden': <><path d="M9 4 3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4Z" /><path d="M9 4v13.5M15 6.5V20" /></>,
  '/vergelijken': <><rect x="3.5" y="11" width="4" height="9" rx="1.2" /><rect x="10" y="4" width="4" height="16" rx="1.2" /><rect x="16.5" y="8" width="4" height="12" rx="1.2" /></>,
  '/mijn': <><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5Z" /></>,
  '/bronnen': <><ellipse cx="12" cy="6" rx="7.5" ry="2.75" /><path d="M4.5 6v6c0 1.5 3.4 2.75 7.5 2.75s7.5-1.25 7.5-2.75V6" /><path d="M4.5 12v6c0 1.5 3.4 2.75 7.5 2.75s7.5-1.25 7.5-2.75v-6" /></>,
  '/developers': <><path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15" /></>,
};

function NavIcon({ to }: { to: string }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" fillOpacity="0" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[to]}
    </svg>
  );
}

/** Of de pagina onder de kop is geschoven: dan pas een haarlijn onder het doorschijnende materiaal. */
function useScrolled() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const check = () => setScrolled(window.scrollY > 2);
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, []);
  return scrolled;
}

export default function Layout({ children }: { children: ReactNode }) {
  const t = useMessages();
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const previous = useRef(pathname);
  const scrolled = useScrolled();

  // Een bestaande sessie oppakken; zonder sessie wordt er niets geladen.
  useEffect(() => { void startAccount(); }, []);

  // Na navigeren: bovenaan beginnen en de focus op de inhoud (ook voor schermlezers).
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  const links = [
    ['/gebieden', t.nav.areas],
    ['/vergelijken', t.nav.compare],
    ['/mijn', t.nav.mine],
    ['/bronnen', t.nav.sources],
    ['/developers', t.nav.developers],
  ] as const;

  return (
    <>
      <a className="skip" href="#inhoud">{t.app.skip}</a>
      <header className="header" data-scrolled={scrolled ? '' : undefined}>
        <div className="container header-bar">
          <Link className="brand" to="/">
            <img src="/logo-128.png" alt="" width="32" height="32" />
            {t.app.name}
          </Link>
          {/* Op een smal scherm staat deze navigatie als tabbalk onderin (CSS). */}
          <nav className="nav" aria-label={t.app.mainNav}>
            {links.map(([to, label]) => (
              <NavLink key={to} to={to} className={to === '/developers' ? 'nav-extra' : undefined}><NavIcon to={to} /><span>{label}</span></NavLink>
            ))}
          </nav>
          <Settings />
        </div>
      </header>
      <main id="inhoud" className="main" ref={main} tabIndex={-1}>
        <div className="container">{children}</div>
      </main>
      <footer className="footer">
        <div className="container">
          <div className="footer-note">
            <p>{t.app.footer}</p>
            <p>{t.app.footerSources}</p>
          </div>
          <div className="footer-cols">
            <div>
              <h2 className="footer-title">{t.app.footerPlatform}</h2>
              <ul>
                {links.slice(0, 3).map(([to, label]) => <li key={to}><Link to={to}>{label}</Link></li>)}
              </ul>
            </div>
            <div>
              <h2 className="footer-title">{t.app.footerAbout}</h2>
              <ul>
                {links.slice(3).map(([to, label]) => <li key={to}><Link to={to}>{label}</Link></li>)}
                <li><Link to="/documentatie">{t.nav.docs}</Link></li>
                <li><Link to="/instellingen">{t.settings.title}</Link></li>
              </ul>
            </div>
            <div>
              <h2 className="footer-title">{t.app.footerDisplay}</h2>
              <Display />
            </div>
          </div>
          <p className="footer-legal">{t.app.footerLegal(new Date().getFullYear())}</p>
        </div>
      </footer>
    </>
  );
}

