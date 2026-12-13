import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { Segmented } from '../ui/components';
import { useMessages, usePreferences, type Theme } from './preferences';
import { account, seesDeveloperPages, startAccount } from '../data/remote/account';
import { useDefaults } from '../data/local';

/** Rechts in de kop: alleen account en instellingen, zoals de globale navigatie van apple.com. */
function Settings() {
  const t = useMessages();
  return (
    <div className="settings">
      <AccountLink />
      <Link className="button button-ghost settings-link" to="/instellingen" aria-label={t.settings.open} title={t.settings.open}>
        {/* Tandwiel met acht gelijke tanden (zoals "gearshape" in SF Symbols), getekend met een vaste formule. */}
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M10.3 4.9L10.57 2.41A9.7 9.7 0 0 1 13.43 2.41L13.7 4.9A7.3 7.3 0 0 1 15.81 5.78L17.77 4.2A9.7 9.7 0 0 1 19.8 6.23L18.22 8.19A7.3 7.3 0 0 1 19.1 10.3L21.59 10.57A9.7 9.7 0 0 1 21.59 13.43L19.1 13.7A7.3 7.3 0 0 1 18.22 15.81L19.8 17.77A9.7 9.7 0 0 1 17.77 19.8L15.81 18.22A7.3 7.3 0 0 1 13.7 19.1L13.43 21.59A9.7 9.7 0 0 1 10.57 21.59L10.3 19.1A7.3 7.3 0 0 1 8.19 18.22L6.23 19.8A9.7 9.7 0 0 1 4.2 17.77L5.78 15.81A7.3 7.3 0 0 1 4.9 13.7L2.41 13.43A9.7 9.7 0 0 1 2.41 10.57L4.9 10.3A7.3 7.3 0 0 1 5.78 8.19L4.2 6.23A9.7 9.7 0 0 1 6.23 4.2L8.19 5.78A7.3 7.3 0 0 1 10.3 4.9Z" /><circle cx="12" cy="12" r="3.1" /></svg>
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
  '/over-ons': <><path d="M5 19c0-8 5.5-13.5 14-14-.5 8.5-6 14-14 14Z" /><path d="M5 19 13 11" /></>,
};
/** Op de telefoon vier tabbladen, zoals op iOS; deze staan dan alleen in de kop van een groot scherm en in de voettekst. */
const EXTRA = new Set(['/over-ons', '/developers']);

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
  const state = account.use();
  const { admin } = state;
  const developer = seesDeveloperPages(state);
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const previous = useRef(pathname);
  const scrolled = useScrolled();

  // Een bestaande sessie oppakken; zonder sessie wordt er niets geladen.
  useEffect(() => { void startAccount(); }, []);

  // Tekstgrootte en beweging uit Instellingen (public/theme.js zet ze al vóór het eerste beeld).
  const { text, motion } = useDefaults();
  useEffect(() => {
    const root = document.documentElement;
    if (text === 'normal') delete root.dataset.text;
    else root.dataset.text = text;
    if (motion === 'reduce') root.dataset.motion = 'reduce';
    else delete root.dataset.motion;
  }, [text, motion]);

  // Na navigeren: bovenaan beginnen en de focus op de inhoud (ook voor schermlezers).
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  // Developers alleen voor beheerders en ontwikkelaars; de eerste drie zijn het platform, de rest gaat over Symbios (zie de voet).
  const links = ([
    ['/gebieden', t.nav.areas],
    ['/vergelijken', t.nav.compare],
    ['/mijn', t.nav.mine],
    ['/bronnen', t.nav.sources],
    ['/over-ons', t.nav.aboutUs],
    ['/developers', t.nav.developers],
  ] as const).filter(([to]) => to !== '/developers' || developer);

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
              <NavLink key={to} to={to} className={EXTRA.has(to) ? 'nav-extra' : undefined}><NavIcon to={to} /><span>{label}</span></NavLink>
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
                {admin && <li><Link to="/beheer">{t.admin.title}</Link></li>}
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

