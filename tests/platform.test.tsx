// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/app/App';
import { CATALOG } from '../src/data/catalog';
import { PreferencesProvider } from '../src/app/preferences';
import { en } from '../src/i18n/en';
import { nl } from '../src/i18n/nl';
import { statusOfScore } from '../src/ui/components';

const open = (path: string) => render(
  <PreferencesProvider>
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  </PreferencesProvider>,
);

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('platform', () => {
  it.each(['/', '/vergelijken', '/mijn', '/methodologie', '/developers', '/developers/componenten', '/bestaat-niet'])(
    'toont %s met precies één hoofdkop', (path) => {
      open(path);
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    },
  );

  it('linkt vanaf developers naar de API-testpagina', () => {
    open('/developers');
    expect(screen.getByRole('link', { name: nl.developers.testOpen }).getAttribute('href')).toBe('/developers/api-test');
  });

  it('wisselt van taal en onthoudt dat', () => {
    open('/');
    fireEvent.click(screen.getByRole('radio', { name: 'EN' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en.home.title);
    expect(localStorage.getItem('symbios:lang')).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('zet het gekozen thema op de pagina', () => {
    open('/');
    fireEvent.change(screen.getByTitle(nl.app.theme), { target: { value: 'dark' } });
    expect(document.documentElement.dataset.theme).toBe('dark');
    fireEvent.change(screen.getByTitle(nl.app.theme), { target: { value: 'system' } });
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('wisselt tabbladen met de pijltjes', () => {
    open('/developers/componenten');
    const first = screen.getByRole('tab', { name: `${nl.components.example} A` });
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe(`${nl.components.example} B`);
  });

  it('deelt scores in', () => {
    expect([statusOfScore(70), statusOfScore(69), statusOfScore(45), statusOfScore(44), statusOfScore(null)])
      .toEqual(['good', 'attention', 'attention', 'poor', 'unknown']);
  });
});

describe('gebiedenoverzicht', () => {
  const loaded = () => screen.findAllByRole('heading', { level: 2 }, { timeout: 20_000 });
  const names = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent);

  it('toont alle gebieden met filters uit de URL', { timeout: 30_000 }, async () => {
    open('/gebieden?provincie=Drenthe');
    await loaded();
    expect(names()).toEqual(['Drents-Friese Wold & Leggelderveld', 'Dwingelderveld']);
    expect((screen.getByLabelText(nl.areas.province) as HTMLSelectElement).value).toBe('Drenthe');
    fireEvent.click(screen.getByRole('button', { name: nl.areas.reset }));
    expect(names()).toHaveLength(CATALOG.length);
  });

  it('zoekt zonder op hoofdletters te letten en meldt een lege uitkomst', { timeout: 30_000 }, async () => {
    open('/gebieden');
    await loaded();
    fireEvent.change(screen.getByLabelText(nl.areas.search), { target: { value: 'VELUWE' } });
    expect(names()).toEqual(['Veluwe']);
    fireEvent.change(screen.getByLabelText(nl.areas.search), { target: { value: 'zzz' } });
    expect(screen.getByText(nl.areas.noneTitle)).toBeTruthy();
  });
});
