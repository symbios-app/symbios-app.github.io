// @vitest-environment jsdom
// Het dashboard van begin tot eind, met nagebootste bronnen: geen aanroepen naar buiten.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import { PreferencesProvider } from '../src/app/preferences';
import { pointRef, areaPath, naturaRef } from '../src/data/areas';
import { measures } from '../src/data/local';
import { nl } from '../src/i18n/nl';
import { fakeFetch } from './fakeSources';

const open = (path: string) => render(
  <PreferencesProvider>
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  </PreferencesProvider>,
);
const wait = { timeout: 25_000 };

beforeAll(() => { vi.stubGlobal('fetch', vi.fn(async (url: string) => fakeFetch(String(url)))); });
afterAll(() => vi.unstubAllGlobals());
afterEach(() => { cleanup(); localStorage.clear(); measures.reset(); });

describe('gebiedsdashboard', () => {
  it('toont voor elk punt een score uit de bronnen en meldt wat ontbreekt', { timeout: 60_000 }, async () => {
    open(areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek'));
    expect((await screen.findByRole('heading', { level: 1 }, wait)).textContent).toBe('Proefplek');
    // Er is hier geen peilbuis: water telt niet mee.
    await screen.findByText(nl.dash.scoreMissing('water'), {}, wait);
    const table = screen.getAllByRole('region', { name: nl.dash.scoreParts }).at(-1)!;
    expect(within(table).getByText(nl.variables.ammonia.name)).toBeTruthy();
    expect(within(table).queryByText(nl.variables.groundwater.name)).toBeNull();
  });

  it('opent een Natura 2000-gebied met soorten en een eigen maatregel', { timeout: 60_000 }, async () => {
    open(areaPath(naturaRef('Naardermeer')));
    expect((await screen.findByRole('heading', { level: 1 }, wait)).textContent).toBe('Naardermeer');
    fireEvent.click(screen.getByRole('tab', { name: nl.dash.tabs.species }));
    expect((await screen.findAllByText('Roerdomp', {}, wait)).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('tab', { name: nl.dash.tabs.management }));
    fireEvent.change(screen.getByLabelText(nl.dash.measureDate), { target: { value: '2024-07-01' } });
    fireEvent.change(screen.getByLabelText(nl.dash.measureNote), { target: { value: 'zuidrand' } });
    fireEvent.click(screen.getByRole('button', { name: nl.dash.save }));
    expect(screen.getByText('zuidrand')).toBeTruthy();
    expect(localStorage.getItem('symbios:maatregelen')).toContain('zuidrand');
  });

  it('blijft werken als een bron uitvalt', { timeout: 60_000 }, async () => {
    open(`${areaPath(pointRef(52.3, 5.11, 500))}?tab=bodem`);
    // De modelschatting van de bodem geeft hier een storing; de grafieken komen toch.
    await screen.findByText(nl.data.sourceError('ISRIC SoilGrids', null), {}, wait);
    expect((await screen.findAllByText(new RegExp(nl.variables.soilMoisture.name), {}, wait)).length).toBeGreaterThan(0);
  });

  it('zegt het als een gebied niet bestaat', async () => {
    open('/gebieden/n2000~Atlantis');
    await screen.findByRole('heading', { name: nl.area.unknown }, wait);
  });
});

describe('analyse en vergelijken', () => {
  it('voorspelt met een methode uit de URL en zegt waarom het soms niet kan', { timeout: 60_000 }, async () => {
    open(`${areaPath(pointRef(52.3, 5.11, 1000))}?tab=analyse&v=temperature&methode=holtWinters&horizon=6`);
    await screen.findByText(new RegExp('Toets op de laatste'), {}, wait);
    expect((screen.getByLabelText(nl.analysis.method) as HTMLSelectElement).value).toBe('holtWinters');
    // Ammoniak is er hier pas sinds 2024: te kort voor Holt-Winters.
    fireEvent.change(screen.getByLabelText(nl.analysis.variable), { target: { value: 'ammonia' } });
    await screen.findByText(new RegExp('minstens 36 maanden'), {}, wait);
  });

  it('zet twee plekken uit de URL naast elkaar', { timeout: 60_000 }, async () => {
    open('/vergelijken?v=precipitation&plek=punt~52.3,5.11,1000!Eerste&plek=n2000~Naardermeer');
    const table = await screen.findByRole('region', { name: nl.compare.tableTitle }, wait);
    expect(within(table).getByText('Eerste')).toBeTruthy();
    expect(within(table).getByText('Naardermeer')).toBeTruthy();
  });
});
