// Voorkeuren van de bezoeker (taal en weergave), bewaard in de eigen browser.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { MESSAGES, type Lang, type Messages } from '../i18n';
import { readStored, store } from './storage';

export type Theme = 'system' | 'light' | 'dark';
type Preferences = { lang: Lang; theme: Theme; setLang: (l: Lang) => void; setTheme: (t: Theme) => void };

const Context = createContext<Preferences | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => readStored('symbios:lang', ['nl', 'en'], 'nl'));
  const [theme, setTheme] = useState<Theme>(() => readStored('symbios:theme', ['system', 'light', 'dark'], 'system'));

  useEffect(() => {
    document.documentElement.lang = lang;
    store('symbios:lang', lang);
  }, [lang]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
    store('symbios:theme', theme);
  }, [theme]);

  const value = useMemo(() => ({ lang, theme, setLang, setTheme }), [lang, theme]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function usePreferences() {
  const value = useContext(Context);
  if (!value) throw new Error('PreferencesProvider ontbreekt');
  return value;
}

/** Teksten in de gekozen taal. */
export const useMessages = (): Messages => MESSAGES[usePreferences().lang];
/** Voor Intl-opmaak van getallen en datums. */
export const useLocale = () => (usePreferences().lang === 'nl' ? 'nl-NL' : 'en-GB');
