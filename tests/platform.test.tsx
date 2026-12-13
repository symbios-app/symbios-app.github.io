// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/app/App';
import { PreferencesProvider } from '../src/app/preferences';
import { en } from '../src/i18n/en';
import { nl } from '../src/i18n/nl';
import { nearZone, statusOfScore } from '../src/ui/components';
import { mapStyle } from '../src/data/local';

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
  mapStyle.reset();
});

describe('platform', () => {
  it.each(['/', '/gebieden', '/vergelijken', '/instellingen', '/mijn', '/bronnen', '/documentatie', '/documentatie/api', '/documentatie/changelogs', '/developers', '/developers/componenten', '/developers/changelogs', '/bestaat-niet', '/documentatie/bestaat-niet'])(
    'toont %s met precies één hoofdkop', async (path) => {
      open(path);
      // Pagina's laden lui; met twee testwerkers tegelijk duurt de eerste keer soms langer dan de standaard 1 s.
      expect(await screen.findAllByRole('heading', { level: 1 }, { timeout: 5000 })).toHaveLength(1);
    },
  );

  it('toont Developers niet zonder account', async () => {
    open('/developers');
    expect(await screen.findByText(nl.developers.signIn)).toBeTruthy();
    expect(screen.queryByRole('link', { name: nl.nav.developers })).toBeNull();
    expect(screen.queryByRole('link', { name: nl.developers.testOpen })).toBeNull();
  });

  it('stuurt het oude adres /methodologie door naar Bronnen', async () => {
    open('/methodologie');
    expect(await screen.findByRole('heading', { level: 1, name: nl.about.title })).toBeTruthy();
  });

  it('toont per bron welke meetwaarden eruit komen', async () => {
    open('/bronnen');
    const lists = await screen.findAllByRole('list', { name: nl.about.inSymbios });
    const names = lists.map((list) => list.textContent ?? '');
    expect(names.some((text) => text.includes(nl.variables.groundwater.name))).toBe(true);
    expect(names.some((text) => text.includes(nl.variables.ammonia.name))).toBe(true);
    expect(names.some((text) => text.includes(nl.variables.ndmi.name))).toBe(true);
    // SoilGrids (één schatting) en de kaartbronnen leveren geen meetreeks: zes bronnen met meetwaarden.
    expect(lists).toHaveLength(6);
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

  it('deelt scores in', () => {
    expect([statusOfScore(70), statusOfScore(69), statusOfScore(45), statusOfScore(44), statusOfScore(null)])
      .toEqual(['good', 'attention', 'attention', 'poor', 'unknown']);
  });

  it('zegt bij welke kleur een toestand dicht in de buurt ligt', () => {
    expect([69, 62, 57, 53, 45, 44, 30, 29, 79, 80].map(nearZone))
      .toEqual(['good', 'good', null, 'poor', 'poor', 'attention', 'attention', null, 'attention', null]);
  });
});

describe('instellingen', () => {
  it('past de kaartweergave aan en houdt minstens één laag aan', async () => {
    open('/instellingen');
    const cells = await screen.findByLabelText(nl.settings.cells) as HTMLInputElement;
    const points = screen.getByLabelText(nl.settings.points) as HTMLInputElement;
    expect(cells.checked).toBe(true);
    expect(cells.disabled).toBe(true); // de enige die aanstaat
    fireEvent.click(points);
    expect(points.checked).toBe(true);
    expect(cells.disabled).toBe(false);
    fireEvent.change(screen.getByLabelText(nl.settings.fade(0)), { target: { value: '60' } });
    expect(screen.getByText(nl.settings.fade(60))).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('symbios:kaartweergave')!)).toEqual({ cells: true, points: true, fade: 60 });
    fireEvent.click(screen.getByRole('button', { name: nl.settings.reset }));
    expect(points.checked).toBe(false);
  });
});
