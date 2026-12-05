// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/app/App';
import { PreferencesProvider } from '../src/app/preferences';
import { en } from '../src/i18n/en';
import { nl } from '../src/i18n/nl';
import { statusOfScore } from '../src/ui/components';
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
  it.each(['/', '/gebieden', '/vergelijken', '/instellingen', '/mijn', '/bronnen', '/documentatie', '/documentatie/api', '/developers', '/developers/componenten', '/bestaat-niet', '/documentatie/bestaat-niet'])(
    'toont %s met precies één hoofdkop', async (path) => {
      open(path);
      expect(await screen.findAllByRole('heading', { level: 1 })).toHaveLength(1);
    },
  );

  it('linkt vanaf developers naar de API-testpagina', async () => {
    open('/developers');
    expect((await screen.findByRole('link', { name: nl.developers.testOpen })).getAttribute('href')).toBe('/developers/api-test');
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
    // SoilGrids (één schatting) en de kaartbronnen leveren geen meetreeks: vijf bronnen met meetwaarden.
    expect(lists).toHaveLength(5);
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

  it('wisselt tabbladen met de pijltjes', async () => {
    open('/developers/componenten');
    const first = await screen.findByRole('tab', { name: `${nl.components.example} A` });
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe(`${nl.components.example} B`);
  });

  it('deelt scores in', () => {
    expect([statusOfScore(70), statusOfScore(69), statusOfScore(45), statusOfScore(44), statusOfScore(null)])
      .toEqual(['good', 'attention', 'attention', 'poor', 'unknown']);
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
