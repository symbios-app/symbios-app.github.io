// @vitest-environment jsdom
// Het dashboard van begin tot eind, met nagebootste bronnen: geen aanroepen naar buiten.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import { PreferencesProvider } from '../src/app/preferences';
import { pointRef, areaPath, naturaRef } from '../src/data/areas';
import { defaults, followed, measures, setDefaults, thresholds, uploads } from '../src/data/local';
import { nl } from '../src/i18n/nl';
import { FONTAINEBLEAU, TODAY, fakeFetch } from './fakeSources';
import { addDays } from '../shared/dates';
import { today } from '../src/features/dashboard/useSources';
import { THEME_WEIGHTS } from '../shared/score';

const open = (path: string) => render(
  <PreferencesProvider>
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  </PreferencesProvider>,
);
const wait = { timeout: 25_000 };

beforeAll(() => { vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => fakeFetch(String(url), init))); });
afterAll(() => vi.unstubAllGlobals());
afterEach(() => { cleanup(); localStorage.clear(); for (const store of [measures, followed, thresholds, uploads, defaults]) store.reset(); });

/** Een tegel die een grafiek kiest, op zijn label. */
const tileOf = (name: string) => screen.getByText(name, { selector: '.kpi-pick .kpi-label' }).closest('button')!;

/** De score is klaar: bij de echte waarde (standaard) staat er hoeveel maatstaven goed zijn. */
const SETTLED = /van [0-9]+ maatstaven goed/;

describe('gebiedsdashboard', () => {
  it('toont voor elk punt een score uit de bronnen en meldt wat ontbreekt', { timeout: 60_000 }, async () => {
    setDefaults({ details: true }); // de regels hieronder staan onder Meer details
    open(areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek'));
    expect((await screen.findByRole('heading', { level: 1 }, wait)).textContent).toBe('Proefplek');
    // Standaard de echte waarde: een oordeel en hoeveel maatstaven goed zijn, met de peilschaal zonder getallen.
    await screen.findByText(SETTLED, {}, wait);
    const gauge = screen.getByRole('img', { name: new RegExp(`^(${nl.status.good}|${nl.status.attention}|${nl.status.poor})`) });
    expect(gauge.querySelector('.marker')).toBeTruthy();
    expect(gauge.querySelector('text')).toBeNull();
    const table = screen.getByRole('region', { name: nl.data.tableOf(nl.dash.scoreParts) });
    // Ammoniak van het model en van het meetstation van Luchtmeetnet, elk een eigen regel.
    expect(within(table).getAllByText(nl.variables.ammonia.name).length).toBeGreaterThan(0);
    expect(within(table).getAllByText(/^Meetstation /).length).toBeGreaterThan(0);
    // Er is hier geen peilbuis, maar water telt toch mee: met het neerslagoverschot.
    expect(within(table).queryByText(nl.variables.groundwater.name)).toBeNull();
    expect(within(table).getAllByText(nl.variables.waterBalance.name).length).toBeGreaterThan(0);
    expect(screen.queryByText(nl.dash.scoreMissing('water'))).toBeNull();
  });

  it('laat water rekenen tot ook het weer er is (het neerslagoverschot telt mee)', { timeout: 60_000 }, async () => {
    // Het eerste stuk van het weerarchief antwoordt pas na 8 s; de peilbuizen meteen (hier zijn er geen).
    const bro = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('bro-grondwatermonitoring')).length;
    const before = bro();
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (String(url).includes('archive-api') && String(url).includes('start_date=2016-01-01')) await new Promise((done) => setTimeout(done, 8000));
      return fakeFetch(String(url), init);
    });
    try {
      open(areaPath(pointRef(52.35, 5.16, 1000), 'Traag weer'));
      const tile = async () => (await screen.findByRole('button', { name: new RegExp(`^${nl.themes.water}`) }, wait)).textContent ?? '';
      // Eerst moeten de peilbuizen binnen zijn: dan zou water zonder het weer "Onbekend" tonen.
      await vi.waitFor(() => expect(bro()).toBeGreaterThan(before), wait);
      await new Promise((done) => setTimeout(done, 2500));
      expect(await tile()).toContain(nl.dash.scoreBusyShort);
      expect(await tile()).not.toContain(nl.status.unknown);
      await screen.findByText(SETTLED, {}, wait);
      expect(await tile()).not.toContain(nl.dash.scoreBusyShort);
    } finally {
      vi.mocked(fetch).mockImplementation(async (url, init) => fakeFetch(String(url), init));
    }
  });

  it('toont de toestand als score van 0 tot 100 als je dat instelt', { timeout: 60_000 }, async () => {
    localStorage.setItem('symbios:score-als', 'score');
    open(areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek'));
    // De kop zegt ook over welke periode: "Toestandsscore · laatste 7 dagen".
    expect((await screen.findByRole('heading', { name: `${nl.dash.scoreTitle} · ${nl.dash.windowColumn.week.toLowerCase()}` }, wait))).toBeTruthy();
    await vi.waitFor(() => expect(document.querySelector('.banner-number')?.textContent).toMatch(/^[0-9]+ [/] 100$/), wait);
    const table = screen.getByRole('region', { name: nl.data.tableOf(nl.dash.scoreParts) });
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toContain(nl.dash.partScore);
  });

  it('gebruikt 1 µg/m³ voor ammoniak waar veel korstmossen en mossen in het wild groeien', { timeout: 60_000 }, async () => {
    // 30 soorten korstmos (naast 1 mos uit de gewone nabootsing) en 40 vaatplanten: 31 van 71 = 44%.
    const many = (n: number) => ({ count: n, results: [], facets: [{ field: 'SPECIES_KEY', counts: Array.from({ length: n }, (_, i) => ({ name: String(1000 + i), count: 1 })) }] });
    vi.mocked(fetch).mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/occurrence/search') && !u.includes('degreeOfEstablishment')) {
        if (u.includes('taxonKey=180&')) return new Response(JSON.stringify(many(30)));
        if (u.includes('taxonKey=7707728')) return new Response(JSON.stringify(many(40)));
      }
      return fakeFetch(u);
    });
    try {
      open(areaPath(pointRef(52.31, 5.12, 1000), 'Heide'));
      await screen.findByText(SETTLED, {}, wait);
      const table = screen.getByRole('region', { name: nl.data.tableOf(nl.dash.scoreParts) });
      expect(within(table).getByText(nl.dash.normOf('1,0 µg/m³'))).toBeTruthy();
      fireEvent.click(screen.getByRole('tab', { name: nl.dash.tabs.species }));
      await screen.findByText(nl.dash.ammoniaHere(1, 31, 44, String(Number(today().slice(0, 4)) - 9)), {}, wait);
    } finally {
      vi.mocked(fetch).mockImplementation(async (url, init) => fakeFetch(String(url), init));
    }
  });

    it('opent een Natura 2000-gebied met soorten en een eigen maatregel', { timeout: 60_000 }, async () => {
    setDefaults({ details: true }); // de regels hieronder staan onder Meer details
    open(areaPath(naturaRef('Naardermeer')));
    expect((await screen.findByRole('heading', { level: 1 }, wait)).textContent).toBe('Naardermeer');
    fireEvent.click(screen.getByRole('tab', { name: nl.dash.tabs.species }));
    expect((await screen.findAllByText('Roerdomp', {}, wait)).length).toBeGreaterThan(0);
    // Weinig korstmossen en mossen: de grens van hogere planten; een vogel brengt geen grens mee.
    expect(screen.getByText(new RegExp(nl.dash.ammoniaHere(3, 2, 67, '2017').slice(0, 40).replace(/[()]/g, '.')))).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: nl.dash.ammoniaColumn })).toBeTruthy();
    // Sorteren op het aantal waarnemingen: standaard van hoog naar laag, met de kolomkop van laag naar hoog.
    const recordsHead = screen.getByRole('columnheader', { name: nl.dash.records });
    expect(recordsHead.getAttribute('aria-sort')).toBe('descending');
    fireEvent.click(within(recordsHead).getByRole('button'));
    expect(recordsHead.getAttribute('aria-sort')).toBe('ascending');
    // Soortgroepen als chips: meerdere tegelijk, "Alle" zet het filter uit.
    const chips = screen.getByRole('group', { name: nl.dash.group });
    const chip = (name: string) => within(chips).getByRole('button', { name });
    expect(chip(nl.dash.allGroups).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(chip(nl.speciesGroups.birds));
    fireEvent.click(chip(nl.speciesGroups.plants));
    expect([chip(nl.speciesGroups.birds), chip(nl.speciesGroups.plants)].map((c) => c.getAttribute('aria-pressed'))).toEqual(['true', 'true']);
    expect(chip(nl.dash.allGroups).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(chip(nl.dash.allGroups));
    expect(chip(nl.speciesGroups.birds).getAttribute('aria-pressed')).toBe('false');
    // Wat de planten zeggen: heideplanten wijzen op sterk zuur; de bodemkaart geeft hier geen pH.
    const signals = (await screen.findByRole('heading', { name: nl.dash.plantSignals.title }, wait)).closest('section')!;
    expect(await within(signals as HTMLElement).findByText(new RegExp(nl.dash.plantSignals.reaction.veryAcid), {}, wait)).toBeTruthy();
    expect(within(signals as HTMLElement).getByText(/van 15 wilde plantensoorten/)).toBeTruthy();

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
    // Het terrein uit het hoogtemodel: een helling op het zuiden.
    const terrain = (await screen.findByRole('heading', { name: nl.dash.terrainTitle }, wait)).closest('section')!;
    await within(terrain).findByText(nl.dash.aspects.S, {}, wait);
    expect(terrain.textContent).toContain(nl.dash.terrainSlope);
  });

  it('zoekt ook buiten Nederland en zegt wat daar ontbreekt', { timeout: 60_000 }, async () => {
    open('/gebieden');
    fireEvent.change(await screen.findByLabelText(nl.explore.search, {}, wait), { target: { value: 'Manhattan' } });
    const result = await screen.findByRole('button', { name: /Manhattan, New York/ }, wait);
    expect(result.textContent).toContain('Verenigde Staten');
    fireEvent.click(result);
    // De straal past bij de omvang van de plaats (5 km).
    fireEvent.click(await screen.findByRole('link', { name: nl.explore.here(nl.explore.meters(5000)) }, wait));
    expect((await screen.findByRole('heading', { level: 1 }, wait)).textContent).toBe('Manhattan, New York');
    fireEvent.click(screen.getByRole('tab', { name: nl.dash.tabs.water }));
    // In de VS vraagt het de USGS; hier staat geen put met dagwaarden.
    expect((await screen.findAllByText(nl.dash.noWells, {}, wait)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { name: nl.surface.title })).toBeNull();
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).startsWith('https://api.waterdata.usgs.gov/'))).toBe(true);
  });

  it("rekent in Frankrijk met de peilbuizen van Hub'Eau en zegt het als er geen rivier is", { timeout: 60_000 }, async () => {
    setDefaults({ details: true }); // de regels hieronder staan onder Meer details
    open(areaPath(pointRef(FONTAINEBLEAU.lat, FONTAINEBLEAU.lon, 500), 'Fontainebleau'));
    await screen.findByText(SETTLED, {}, wait);
    const table = screen.getByRole('region', { name: nl.data.tableOf(nl.dash.scoreParts) });
    expect(within(table).getAllByText(nl.variables.groundwater.name).length).toBeGreaterThan(0);
    expect(within(table).getAllByText(nl.variables.deepSoilMoisture.name).length).toBeGreaterThan(0);
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes('hubeau.eaufrance.fr/api/v1/niveaux_nappes/chroniques?code_bss=02945X0087%2FP2'))).toBe(true);
    // Gemeten NO₂ bij een station van OpenAQ telt mee, met waar het vandaan komt; de brand van gisteren staat alleen op de kaart.
    expect(within(table).getByText(nl.dash.placeStation('Melun (Airparif)', '5,8'))).toBeTruthy();
    expect(screen.getByLabelText(nl.dash.firesLayer(1))).toBeTruthy();
    // Wat elke maatstaf meeweegt, telt op tot 100%.
    const cells = [...table.querySelectorAll<HTMLElement>('.share')];
    expect(cells.every((c) => /^\d+(,\d)?%$/.test(c.textContent ?? ''))).toBe(true);
    const weights = cells.map((cell) => Number(cell.dataset.share));
    expect(weights.length).toBeGreaterThan(3);
    expect(weights.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
    // Hier loopt geen rivier van 10 m³/s langs: op Water staat de reden.
    fireEvent.click(screen.getByRole('tab', { name: nl.dash.tabs.water }));
    expect((await screen.findAllByText(nl.dash.noRiver, {}, wait)).length).toBeGreaterThan(0);
  });

  it('vindt een rivier bij het gebied en zet de afvoer in de score', { timeout: 60_000 }, async () => {
    open(areaPath(pointRef(52.3, 5.11, 1000), 'Rivierplek'));
    await screen.findByText(SETTLED, {}, wait);
    const table = screen.getByRole('region', { name: nl.data.tableOf(nl.dash.scoreParts) });
    expect(within(table).getAllByText(nl.variables.riverDischarge.name).length).toBeGreaterThan(0);
  });

  it('toont een kaartlaag uit de URL met legenda, en buiten Nederland alleen de wereldlagen', { timeout: 60_000 }, async () => {
    open(`${areaPath(naturaRef('Naardermeer'))}?kaartlaag=habitat`);
    const select = await screen.findByLabelText(nl.layers.title, {}, wait) as HTMLSelectElement;
    expect(select.value).toBe('habitat');
    const legend = screen.getByRole('list', { name: nl.layers.habitat.name });
    expect(within(legend).getByText('Bossen')).toBeTruthy();
    expect([...select.options].map((o) => o.value)).toEqual(['', 'soilmap', 'habitat', 'natureNetwork', 'landcover', 'protected', 'treeLoss', 'farmland', 'nitrogen']);
    cleanup();
    open(`${areaPath(pointRef(-1.29, 36.82, 1000))}?kaartlaag=habitat`);
    const abroad = await screen.findByLabelText(nl.layers.title, {}, wait) as HTMLSelectElement;
    expect([...abroad.options].map((o) => o.value)).toEqual(['', 'landcover', 'protected', 'treeLoss']);
    expect(abroad.value).toBe('');
  });

  it('toont oppervlaktewater bij een meetpunt van Rijkswaterstaat, en anders waarom niet', { timeout: 60_000 }, async () => {
    const water = () => vi.mocked(fetch).mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith('/api/water/'));
    open(`${areaPath(pointRef(51.97, 4.13, 500))}?tab=water`);
    const section = (await screen.findByRole('heading', { name: nl.surface.title }, wait)).closest('section')!;
    await within(section).findByText(nl.surface.measures.T, {}, wait);
    expect(section.textContent).toContain('7,4');
    expect(section.textContent).toContain(nl.surface.measures.WATHTE);
    expect(water()).toEqual(['/api/water/hoekvanholland']);
    cleanup();
    // Op de Veluwe ligt geen meetpunt binnen 10 km: geen aanvraag, wel de reden.
    open(`${areaPath(pointRef(52.15, 5.85, 500))}?tab=water`);
    await screen.findByText(nl.surface.none, {}, wait);
    expect(water()).toHaveLength(1);
  });

  it('zegt het als een gebied niet bestaat', async () => {
    open('/gebieden/n2000~Atlantis');
    await screen.findByRole('heading', { name: nl.area.unknown }, wait);
  });
});

describe('analyse en vergelijken', () => {
  it('voorspelt met een methode uit de URL en zegt waarom het soms niet kan', { timeout: 60_000 }, async () => {
    // Standaard: automatisch, met de toets, het aandeel van de methoden en de verwachte fout per maand.
    open(`${areaPath(pointRef(52.3, 5.11, 1000))}?tab=analyse&v=temperature&horizon=6`);
    await screen.findByText(/Bij de toets \(\d+ eerdere momenten\)/, {}, wait);
    expect((screen.getByLabelText(nl.analysis.method) as HTMLSelectElement).value).toBe('auto');
    expect(screen.getByText(/Nu: Seizoen en nawerking/)).toBeTruthy();
    const frame = screen.getByRole('heading', { level: 3, name: /: Automatisch \(nauwkeurigst\)$/ }).closest('figure')!;
    fireEvent.click(within(frame).getByRole('button', { name: nl.data.showTable }));
    expect(within(frame).getByRole('columnheader', { name: nl.analysis.expectedError })).toBeTruthy();
    expect(within(frame).getAllByText(/^± \d/).length).toBe(6);
    cleanup();

    open(`${areaPath(pointRef(52.3, 5.11, 1000))}?tab=analyse&v=temperature&methode=holtWinters&horizon=6`);
    await screen.findByText(/Bij de toets \(\d+ eerdere momenten\)/, {}, wait);
    expect((screen.getByLabelText(nl.analysis.method) as HTMLSelectElement).value).toBe('holtWinters');
    // Ammoniak is er hier pas sinds 2024: te kort voor Holt-Winters.
    fireEvent.change(screen.getByLabelText(nl.analysis.variable), { target: { value: 'ammonia' } });
    await screen.findByText(new RegExp('minstens 36 maanden'), {}, wait);
  });

  it('voorspelt ook eigen metingen en berekent eerdere maanden uit het verband met het weer', { timeout: 60_000 }, async () => {
    // Eigen pH-metingen van ruim een jaar die met de (nagebootste) temperatuur meebewegen.
    const ref = pointRef(52.3, 5.11, 1000);
    const points: { observed_at: string; value: number }[] = [];
    for (let d = addDays(TODAY, -460); d < addDays(TODAY, -35); d = addDays(d, 2)) {
      points.push({ observed_at: d, value: +(4.2 + 0.05 * (11 + 7 * Math.sin(Date.parse(d) / 5.8e9))).toFixed(3) });
    }
    uploads.set([{ id: 'ph1', ref, area: 'Proefplek', name: 'pH', unit: '', uploaded: TODAY, points }]);
    open(`${areaPath(ref)}?tab=analyse&v=eigen-ph1&horizon=6`);
    await screen.findByText(/Daarom zijn eerdere maanden berekend uit het verband met/, {}, wait);
    const select = screen.getByLabelText(nl.analysis.variable) as HTMLSelectElement;
    expect(select.value).toBe('eigen-ph1');
    expect(within(select).getByRole('group', { name: nl.analysis.ownData })).toBeTruthy();
    // Nieuwe meetwaarden staan in de lijst, ook het berekende brandrisico (zodra het weer binnen is).
    expect(await within(select).findByRole('option', { name: nl.variables.fireRisk.name }, wait)).toBeTruthy();
    expect(within(select).getByRole('option', { name: nl.variables.deepSoilMoisture.name })).toBeTruthy();
    await screen.findByText(/Bij de toets \(\d+ eerdere momenten\)/, {}, wait);
    expect(screen.getByText(nl.analysis.computed, { selector: '.legend li' })).toBeTruthy();
    // De band is vast 95% en wordt in gewone taal uitgelegd.
    expect(screen.getByText(nl.analysis.bandComputed, { selector: '.legend li' })).toBeTruthy();
  });

  it('zet twee plekken uit de URL naast elkaar', { timeout: 60_000 }, async () => {
    open('/vergelijken?v=precipitation&plek=punt~52.3,5.11,1000!Eerste&plek=n2000~Naardermeer');
    const table = await screen.findByRole('region', { name: nl.data.tableOf(nl.compare.tableTitle) }, wait);
    expect(within(table).getByText('Eerste')).toBeTruthy();
    expect(await within(table).findByText('Naardermeer', {}, wait)).toBeTruthy();
    // Met uitleg, en de waarschuwing dat deze plekken in dezelfde modelcel liggen.
    expect(await screen.findByRole('heading', { name: nl.compare.explain.title }, wait)).toBeTruthy();
    expect(screen.getByText(nl.compare.explain.sameCell(9))).toBeTruthy();
  });

  it('toont een plek zodra die binnen is, ook als een andere nog laadt', { timeout: 60_000 }, async () => {
    // Het weer van de tweede plek blijft hangen tot het einde van de test.
    let release = () => {};
    const held = new Promise<void>((done) => { release = done; });
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (String(url).includes('open-meteo') && String(url).includes('latitude=51.7')) await held;
      return fakeFetch(String(url), init);
    });
    try {
      open('/vergelijken?v=humidity&plek=punt~52.3,5.11,1000!Eerste&plek=punt~51.7,4.9,1000!Tweede');
      const table = await screen.findByRole('region', { name: nl.data.tableOf(nl.compare.tableTitle) }, wait);
      expect(within(table).getByText('Eerste')).toBeTruthy();
      expect(within(table).queryByText('Tweede')).toBeNull();
      expect(screen.getByText(nl.compare.loading('Tweede'))).toBeTruthy();
      release();
      expect(await within(table).findByText('Tweede', {}, wait)).toBeTruthy();
      expect(screen.queryByText(nl.compare.loading('Tweede'))).toBeNull();
    } finally {
      release();
      vi.mocked(fetch).mockImplementation(async (url, init) => fakeFetch(String(url), init));
    }
  });
});

describe('eigen gegevens en rapport', () => {
  const path = areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek');

  it('waarschuwt als een ingestelde grens wordt overschreden en toont die onder Mijn Symbios', { timeout: 60_000 }, async () => {
    open(`${path}&tab=beheer`);
    await screen.findByRole('heading', { name: nl.limits.title }, wait);
    fireEvent.change(screen.getByLabelText(new RegExp(`^${nl.limits.variable}`)), { target: { value: 'ammonia' } });
    fireEvent.change(screen.getByLabelText(nl.limits.value), { target: { value: '1,5' } });
    fireEvent.click(screen.getByRole('button', { name: nl.limits.add }));
    await screen.findByText(nl.mine.breached, {}, wait);
    expect(thresholds.get()[0]).toMatchObject({ variable: 'ammonia', operator: 'above', limit: 1.5, area: 'Proefplek' });
    cleanup();

    open('/mijn');
    fireEvent.click(await screen.findByRole('button', { name: nl.mine.check }, wait));
    await screen.findByText(nl.mine.breached, {}, wait);
  });

  it('leest een upload en meldt foute regels', { timeout: 60_000 }, async () => {
    open(`${path}&tab=beheer`);
    const input = await screen.findByLabelText(nl.upload.file, {}, wait);
    const file = new File(['datum;waarde\n2026-01-01;6,4\n2026-01-02;niets\n01-02-2026;6.1\n'], 'ph.csv', { type: 'text/csv' });
    // jsdom kent File.text() niet in elke versie.
    Object.defineProperty(file, 'text', { value: async () => 'datum;waarde\n2026-01-01;6,4\n2026-01-02;niets\n01-02-2026;6.1\n' });
    fireEvent.change(input, { target: { files: [file] } });
    await screen.findByText(new RegExp('2 dagen gevonden'), {}, wait);
    expect(screen.getByText(`${nl.upload.line(3)}: ${nl.upload.reasons.value}`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: nl.upload.save }));
    expect(uploads.get()[0]).toMatchObject({ name: 'ph', points: [{ observed_at: '2026-01-01', value: 6.4 }, { observed_at: '2026-02-01', value: 6.1 }] });
  });

  it('maakt een rapport dat af te drukken is', { timeout: 60_000 }, async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    open(`/gebieden/${encodeURIComponent(pointRef(52.3, 5.11, 1000))}/rapport?naam=Proefplek`);
    await screen.findByRole('heading', { level: 1, name: nl.report.title('Proefplek') }, wait);
    const button = screen.getByRole('button', { name: nl.report.print }) as HTMLButtonElement;
    await vi.waitFor(() => expect(button.disabled).toBe(false), wait);
    fireEvent.click(button);
    expect(print).toHaveBeenCalled();
    await screen.findByText('Roerdomp', {}, wait);
  });
});

describe('satelliet', () => {
  it('laadt Sentinel-2 pas op het tabblad Biodiversiteit, en toont groenheid en kroonvocht', { timeout: 60_000 }, async () => {
    const satellite = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url) === '/api/satellite').length;
    const before = satellite();
    open(areaPath(pointRef(52.34, 5.15, 1000), 'Satelliet'));
    await screen.findByText(SETTLED, {}, wait);
    expect(satellite()).toBe(before);
    fireEvent.click(screen.getByRole('tab', { name: nl.dash.tabs.biodiversity }));
    expect((await screen.findAllByText(nl.variables.ndvi.name, {}, wait)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(nl.variables.ndmi.name).length).toBeGreaterThan(0);
    // De tegel opent zijn grafiek, met de bron eronder.
    fireEvent.click(tileOf(nl.variables.ndvi.name));
    expect(screen.getAllByText(/Copernicus Sentinel-2/).length).toBeGreaterThan(0);
    expect(satellite() - before).toBe(Number(today().slice(0, 4)) - 2016);
  });
});

describe('vorst en zon', () => {
  it('laadt pas op het tabblad Klimaat en weer, met vorstdagen en de langste droge periode', { timeout: 60_000 }, async () => {
    const climate = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('sunshine_duration')).length;
    const before = climate();
    open(areaPath(pointRef(52.33, 5.14, 1000), 'Vorst'));
    await screen.findByText(SETTLED, {}, wait);
    expect(climate()).toBe(before);
    fireEvent.click(screen.getByRole('tab', { name: nl.dash.tabs.climate }));
    expect((await screen.findAllByText(nl.dash.frostDays, {}, wait)).length).toBe(1);
    expect(screen.getByText(nl.dash.dryRun)).toBeTruthy();
    expect(screen.getAllByText(nl.variables.minTemperature.name).length).toBeGreaterThan(0);
    expect(screen.getAllByText(nl.variables.sunshine.name).length).toBeGreaterThan(0);
    // Archief in stukken (per jaar) plus één verwachting.
    expect(climate() - before).toBeGreaterThan(1);
    // Niet in de analyse: die hangt niet af van welke tab eerst open was.
    fireEvent.click(screen.getByRole('tab', { name: nl.dash.tabs.analysis }));
    expect((await screen.findAllByRole('option', { name: nl.variables.temperature.name }, wait)).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('option', { name: nl.variables.sunshine.name })).toEqual([]);
  });
});

describe('vorst en zon na het weer', () => {
  it('vraagt vorst en zon pas als het weer binnen is (minuutgrens van Open-Meteo)', { timeout: 60_000 }, async () => {
    const start = vi.mocked(fetch).mock.calls.length;
    open(`${areaPath(pointRef(52.335, 5.145, 1000), 'Volgorde')}&tab=klimaat`);
    await screen.findAllByText(nl.dash.frostDays, {}, wait);
    const urls = vi.mocked(fetch).mock.calls.slice(start).map(([url]) => String(url));
    const weather = urls.flatMap((u, i) => (u.includes('open-meteo.com') && u.includes('temperature_2m_mean') ? [i] : []));
    const climate = urls.flatMap((u, i) => (u.includes('sunshine_duration') ? [i] : []));
    expect(weather.length).toBeGreaterThan(0);
    expect(climate.length).toBeGreaterThan(0);
    expect(Math.min(...climate)).toBeGreaterThan(Math.max(...weather));
  });
});

describe('meetstations', () => {
  it('laadt Luchtmeetnet meteen voor de score, en toont het op Lucht als tweede lijn naast het model', { timeout: 60_000 }, async () => {
    setDefaults({ details: true }); // de regels hieronder staan onder Meer details
    const stations = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes('api.luchtmeetnet.nl')).length;
    const before = stations();
    open(areaPath(pointRef(52.32, 5.13, 1000), 'Bij Almere'));
    await screen.findByText(SETTLED, {}, wait);
    // Al in de score, voordat iemand de tab Lucht opent (de weken kunnen al bewaard zijn van een eerdere plek).
    const table = screen.getByRole('region', { name: nl.data.tableOf(nl.dash.scoreParts) });
    expect(within(table).getAllByText(/^Meetstation /).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: nl.dash.tabs.air }));
    // Bij een stof met een station dichtbij (hier stikstofdioxide en fijnstof) een tweede lijn met legenda en bron.
    const label = new RegExp(`^${nl.dash.stationLine('')}`);
    const tile = (id: 'ammonia' | 'nitrogenDioxide' | 'pm25') => tileOf(nl.variables[id].name);
    await screen.findByText(nl.variables.nitrogenDioxide.name, { selector: '.kpi-pick .kpi-label' }, wait);
    fireEvent.click(tile('nitrogenDioxide'));
    expect(tile('nitrogenDioxide').getAttribute('aria-pressed')).toBe('true');
    expect((await screen.findAllByText(label, {}, wait)).length).toBe(1);
    expect(screen.getAllByText('RIVM Luchtmeetnet').length).toBeGreaterThan(0);
    fireEvent.click(tile('pm25'));
    expect((await screen.findAllByText(label, {}, wait)).length).toBe(1);
    fireEvent.click(tile('ammonia'));
    await vi.waitFor(() => expect(screen.queryAllByText(label)).toHaveLength(0));
    expect(stations() - before).toBeLessThanOrEqual(15);
  });
});

describe('meer details', () => {
  it('verbergt technische regels standaard en toont ze met Meer details', { timeout: 60_000 }, async () => {
    open(areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek'));
    await screen.findByText(SETTLED, {}, wait);
    expect(screen.queryByText(nl.dash.windowNote.week)).toBeNull();
    expect(screen.queryByText(/^Gewicht per thema/)).toBeNull();
    // Meldingen die ertoe doen blijven: de tabel met de opbouw staat er gewoon.
    expect(screen.getByRole('region', { name: nl.data.tableOf(nl.dash.scoreParts) })).toBeTruthy();
    cleanup();
    setDefaults({ details: true });
    open(areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek'));
    await screen.findByText(nl.dash.windowNote.week, {}, wait);
  });
});

describe('eenheden', () => {
  it('toont temperatuur in °F na de keuze in Instellingen, de score blijft hetzelfde', { timeout: 60_000 }, async () => {
    open('/instellingen');
    const group = await screen.findByRole('group', { name: nl.settings.temperature }, wait);
    fireEvent.click(within(group).getByRole('radio', { name: '°F' }));
    expect(JSON.parse(localStorage.getItem('symbios:standaard')!)).toMatchObject({ temperature: 'F' });
    cleanup();
    open(`${areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek')}&tab=klimaat`);
    await screen.findByLabelText(`${nl.dash.period} (${nl.variables.temperature.name} (°F))`, {}, wait);
  });
});

describe('eigen score-instellingen', () => {
  it('meldt eigen instellingen bij de toestand en zegt welk thema niet meetelt', { timeout: 60_000 }, async () => {
    open(areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek'));
    await screen.findByText(SETTLED, {}, wait);
    expect(screen.queryByRole('link', { name: nl.dash.customScore })).toBeNull();
    cleanup();
    setDefaults({ weightSoil: 0, air: 'eu' });
    open(areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek'));
    await screen.findByText(SETTLED, {}, wait);
    expect(screen.getByRole('link', { name: nl.dash.customScore }).getAttribute('href')).toBe('/instellingen#score');
    expect(screen.getAllByText(nl.dash.notCounted).length).toBe(1);
  });
});

describe('score per periode', () => {
  it('rekent de score standaard over een week, en over een jaar als je dat kiest', { timeout: 60_000 }, async () => {
    setDefaults({ details: true }); // de regels hieronder staan onder Meer details
    open(areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek'));
    await screen.findByText(SETTLED, {}, wait);
    await screen.findByText(nl.dash.windowNote.week, {}, wait);
    const table = () => screen.getByRole('region', { name: nl.data.tableOf(nl.dash.scoreParts) });
    expect(within(table()).getAllByText(nl.dash.windowColumn.week).length).toBeGreaterThan(0);
    // Klimaat en weer heeft ook buiten het groeiseizoen een score: het brandrisico telt het hele jaar.
    expect(within(table()).getAllByText(nl.variables.fireRisk.name).length).toBeGreaterThan(0);
    // Eén tijdkeuze bovenaan: Jaar geldt voor de toestand en voor de grafieken.
    fireEvent.click(within(screen.getByRole('group', { name: nl.dash.period })).getByRole('radio', { name: nl.dash.times.year }));
    await vi.waitFor(() => expect(within(table()).getAllByText(nl.dash.windowColumn.year).length).toBeGreaterThan(0));
    expect(screen.queryByText(nl.dash.windowNote.week)).toBeNull();
    // Langer dan een jaar: de toestand blijft over het laatste jaar gaan.
    fireEvent.click(within(screen.getByRole('group', { name: nl.dash.period })).getByRole('radio', { name: nl.dash.times['5year'] }));
    await vi.waitFor(() => expect(document.querySelector('.banner-window')?.textContent).toContain(nl.dash.windowColumn.year.toLowerCase()));
    fireEvent.click(screen.getByRole('tab', { name: nl.dash.tabs.climate }));
    const select = await screen.findByLabelText(`${nl.dash.period} (${nl.variables.temperature.name} (°C))`, {}, wait) as HTMLSelectElement;
    expect(select.value).toBe('5year');
  });

  it('neemt de standaardperiodes uit Instellingen → Geavanceerd', { timeout: 60_000 }, async () => {
    setDefaults({ details: true }); // de regels hieronder staan onder Meer details
    open('/instellingen');
    const button = await screen.findByRole('button', { name: nl.settings.advanced }, wait);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    fireEvent.change(screen.getByLabelText(nl.settings.defaultPeriod), { target: { value: 'month' } });
    expect(JSON.parse(localStorage.getItem('symbios:standaard')!)).toMatchObject({ period: 'month' });
    cleanup();
    open(`${areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek')}&tab=klimaat`);
    const select = await screen.findByLabelText(`${nl.dash.period} (${nl.variables.temperature.name} (°C))`, {}, wait) as HTMLSelectElement;
    expect(select.value).toBe('month');
    cleanup();
    open(areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek'));
    await screen.findByText(nl.dash.windowNote.month, {}, wait);
  });
});

describe('omgevingskaart', () => {
  it('toont bij klimaat en weer een kaart met keuzelijst en de waarden als tabel', { timeout: 60_000 }, async () => {
    open(`${areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek')}&tab=klimaat`);
    const section = (await screen.findByRole('heading', { name: nl.dash.envTitle }, wait)).closest('section')!;
    const select = within(section).getByLabelText(nl.dash.envLayer) as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(['Temperatuur', 'Neerslag', 'Wind', 'Luchtvochtigheid']);
    fireEvent.click(await within(section).findByText(nl.dash.envTable, {}, wait));
    const table = await within(section).findByRole('table', {}, wait);
    expect(within(table).getAllByText('7,5 °C')).toHaveLength(25);
    fireEvent.change(select, { target: { value: 'wind' } });
    expect(await within(section).findAllByText(nl.dash.compass[5], {}, wait)).toHaveLength(25); // 203° = ZW
  });
});

describe('zelfde periode, eerdere jaren', () => {
  it('zet in een grafiek dezelfde week van eerdere jaren ernaast, en toont de toestand per jaar', { timeout: 60_000 }, async () => {
    open(`${areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek')}&tab=klimaat`);
    const toggle = await screen.findByRole('button', { name: nl.dash.yearsToggle }, wait);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle);
    const frame = (await screen.findByRole('heading', { name: nl.dash.yearTitleOf(nl.variables.temperature.name) }, wait)).closest('figure')!;
    fireEvent.click(within(frame).getByRole('button', { name: nl.data.showTable }));
    const table = await within(frame).findByRole('table', {}, wait);
    expect(within(table).getByText(nl.dash.yearNow)).toBeTruthy();
    expect(within(table).getByText(nl.dash.yearsAgo(1))).toBeTruthy();
    // Weergegevens sinds 2016: tien eerdere jaren.
    expect(within(table).getByText(nl.dash.yearsAgo(10))).toBeTruthy();
    expect(within(table).getAllByText('7 / 7').length).toBeGreaterThan(5);
    // De tijdkeuze bovenaan stuurt ook dit: een maand.
    fireEvent.click(within(screen.getByRole('group', { name: nl.dash.period })).getByRole('radio', { name: nl.dash.times.month }));
    expect((await screen.findAllByText('30 / 30', {}, wait)).length).toBeGreaterThan(5);
    // Een andere tegel houdt de schakelaar aan.
    fireEvent.click(tileOf(nl.variables.precipitation.name));
    expect(await screen.findByRole('heading', { name: nl.dash.yearTitleOf(nl.variables.precipitation.name) }, wait)).toBeTruthy();
    // Op het overzicht de toestand in dezelfde periode van eerdere jaren.
    fireEvent.click(screen.getByRole('tab', { name: nl.dash.tabs.overview }));
    const years = (await screen.findByRole('heading', { name: nl.dash.scoreYears }, wait)).closest('div')!;
    expect(within(years).getAllByRole('listitem').length).toBeGreaterThan(3);
  });
});

describe('opnieuw berekenen', () => {
  it('haalt de bronnen opnieuw op, toont de score ervoor en erna en remt daarna', { timeout: 60_000 }, async () => {
    const calls = () => (fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.filter(([url]) => String(url).includes('archive-api')).length;
    open(`${areaPath(pointRef(52.31, 5.12, 1000), 'Herbereken')}&tab=beheer`);
    const button = await screen.findByRole('button', { name: nl.dash.recalcButton }, wait) as HTMLButtonElement;
    // Eerst de eerste berekening laten afronden.
    await screen.findByText(SETTLED, {}, wait);
    const before = calls();
    fireEvent.click(button);
    await screen.findByText(new RegExp(nl.dash.recalcDone('.*', '\\d+', '\\d+').replace(/[()]/g, '')), {}, wait);
    expect(calls()).toBeGreaterThan(before);
    expect(button.disabled).toBe(true);
  });
});

describe('alleen actuele metingen in de tegels', () => {
  it('toont bij een oude reeks geen waarde maar de datum van de laatste meting', async () => {
    const { default: VariableTile } = await import('../src/features/dashboard/VariableTile');
    const { PreferencesProvider: Provider } = await import('../src/app/preferences');
    const old = { variable: 'groundwater' as const, unit: 'm -mv', source: 'bro' as const, resolution_m: null, confidence_tier: 1 as const,
      points: [{ observed_at: '2019-05-01', value: 1.2 }, { observed_at: '2019-06-01', value: 1.4 }] };
    render(<Provider><VariableTile series={old} period={{ from: '2019-01-01', to: '2026-11-29' }} /></Provider>);
    expect(screen.getByText(nl.dash.lastMeasured('1 jun 2019'))).toBeTruthy();
    expect(screen.queryByText('1,4')).toBeNull();
    expect(document.querySelector('.sparkline')).toBeNull();
  });
});

describe('grondwater ten opzichte van NAP', () => {
  it('geeft de tegel dezelfde trend als bij de diepte, en de stand als maaiveld min diepte', async () => {
    const { default: VariableTile } = await import('../src/features/dashboard/VariableTile');
    const { PreferencesProvider: Provider } = await import('../src/app/preferences');
    // Een week op 1,20 m en een week op 1,30 m onder maaiveld: het grondwater zakt 10 cm.
    const points = Array.from({ length: 14 }, (_, i) => ({ observed_at: addDays(today(), i - 14), value: i < 7 ? 1.2 : 1.3 }));
    const well = { variable: 'groundwater' as const, unit: 'm -mv', source: 'bro' as const, resolution_m: null, confidence_tier: 1 as const, points, ground: 25 };
    const period = { from: addDays(today(), -7), to: addDays(today(), -1) };
    render(<Provider><VariableTile series={well} period={period} /></Provider>);
    expect(screen.getByText(nl.trend.down)).toBeTruthy();
    expect(screen.getByText('1,30')).toBeTruthy();
    cleanup();
    setDefaults({ groundwater: 'level' });
    render(<Provider><VariableTile series={well} period={period} /></Provider>);
    // Een marge van 2% van 23,7 m zou dit "gelijk" noemen; de trend wordt op de diepte bepaald.
    expect(screen.getByText(nl.trend.down)).toBeTruthy();
    expect(screen.getByText('23,70')).toBeTruthy();
    expect(screen.getByText('-0,10 m')).toBeTruthy();
  });
});

describe('weinig waarnemingen', () => {
  it('zegt bij een onvolledige soortenlijst hoeveel soorten er waarschijnlijk minstens zijn', async () => {
    const { default: VariableTile } = await import('../src/features/dashboard/VariableTile');
    const { PreferencesProvider: Provider } = await import('../src/app/preferences');
    const species = (estimate: number) => ({
      variable: 'speciesCount' as const, unit: '', source: 'gbif' as const, resolution_m: null, confidence_tier: 2 as const,
      points: [{ observed_at: '2025-01-01', value: 19 }], estimate: [{ observed_at: '2025-01-01', value: estimate }],
    });
    const period = { from: '2025-01-01', to: '2025-12-31' };
    const { rerender } = render(<Provider><VariableTile series={species(92)} period={period} /></Provider>);
    expect(screen.getByText(nl.dash.fewRecords('92'))).toBeTruthy();
    // Bijna alle geschatte soorten gemeld: niets te melden.
    rerender(<Provider><VariableTile series={species(21)} period={period} /></Provider>);
    expect(screen.queryByText(nl.dash.fewRecords('21'))).toBeNull();
  });
});

describe('een eigen periode per grafiek', () => {
  it('kiest bij één grafiek een andere periode, ook met eigen data; standaard is het een week', { timeout: 60_000 }, async () => {
    open(`${areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek')}&tab=klimaat`);
    const about = (id: 'temperature' | 'precipitation', unit: string) => `${nl.dash.period} (${nl.variables[id].name} (${unit}))`;
    const tile = (id: 'temperature' | 'precipitation') => tileOf(nl.variables[id].name);
    const select = await screen.findByLabelText(about('temperature', '°C'), {}, wait) as HTMLSelectElement;
    expect(select.value).toBe('week');
    // De komende week uit de weersverwachting staat er als stippellijn achter.
    expect(select.closest('.chartframe')!.querySelector('.chart-forecast')).not.toBeNull();
    // "Zoals de periodebalk" bestaat niet meer.
    expect([...select.options].map((o) => o.value)).not.toContain('');
    fireEvent.change(select, { target: { value: 'custom' } });
    // Eigen data beginnen bij wat er nu staat: de laatste week.
    const last = addDays(today(), -1);
    const from = await screen.findByLabelText(`${nl.dash.from} (${nl.variables.temperature.name} (°C))`, {}, wait) as HTMLInputElement;
    expect(from.value).toBe(addDays(last, -6));
    fireEvent.change(from, { target: { value: '2024-04-01' } });
    await vi.waitFor(() => expect((screen.getByLabelText(`${nl.dash.from} (${nl.variables.temperature.name} (°C))`) as HTMLInputElement).value).toBe('2024-04-01'));
    // Een eigen keuze heet "Aangepast", met een knop terug naar de periode van bovenaan.
    expect(screen.getByText(nl.dash.adjusted)).toBeTruthy();
    // De andere grafieken blijven op een week; terug bij de temperatuur staat de eigen periode er nog.
    fireEvent.click(tile('precipitation'));
    expect((await screen.findByLabelText(about('precipitation', 'mm'), {}, wait) as HTMLSelectElement).value).toBe('week');
    expect(screen.queryByText(nl.dash.adjusted)).toBeNull();
    fireEvent.click(tile('temperature'));
    expect((await screen.findByLabelText(`${nl.dash.from} (${nl.variables.temperature.name} (°C))`, {}, wait) as HTMLInputElement).value).toBe('2024-04-01');
    fireEvent.click(screen.getByRole('button', { name: nl.dash.backTo(nl.dash.times.week) }));
    await vi.waitFor(() => expect(screen.queryByLabelText(`${nl.dash.from} (${nl.variables.temperature.name} (°C))`)).toBeNull());
    expect((screen.getByLabelText(about('temperature', '°C')) as HTMLSelectElement).value).toBe('week');
  });

  it('zoekt verbanden over een gekozen periode', { timeout: 60_000 }, async () => {
    open(`${areaPath(pointRef(52.3, 5.11, 1000))}?tab=analyse&x=temperature&y=precipitation&tijd-verband=5year`);
    const months = Number((await screen.findByText(nl.analysis.pairs, {}, wait)).nextElementSibling!.textContent);
    // Een vraag als titel en één zin als conclusie.
    expect(screen.getByRole('heading', { name: nl.analysis.question('luchttemperatuur', 'neerslag', '') })).toBeTruthy();
    expect(screen.getByText(/luchttemperatuur/i, { selector: '.correlation strong' })).toBeTruthy();
    expect(months).toBeGreaterThanOrEqual(58);
    expect(months).toBeLessThanOrEqual(61);
    // Over een jaar zijn er nog maar 12 of 13 maanden; met een half jaar is het te weinig.
    const select = screen.getByLabelText(`${nl.dash.period} (${nl.analysis.correlationTitle})`);
    fireEvent.change(select, { target: { value: 'year' } });
    await vi.waitFor(() => expect(Number(screen.getByText(nl.analysis.pairs).nextElementSibling!.textContent)).toBeLessThanOrEqual(13), wait);
    fireEvent.change(select, { target: { value: 'custom' } });
    fireEvent.change(await screen.findByLabelText(`${nl.dash.from} (${nl.analysis.correlationTitle})`, {}, wait), { target: { value: addDays(today(), -180) } });
    await screen.findByText(nl.analysis.tooFewPairs, {}, wait);
  });

  it('toont alle verbanden met hoe sterk ze hier zijn en wat de komende week doet', { timeout: 60_000 }, async () => {
    open(`${areaPath(pointRef(52.3, 5.11, 1000))}?tab=analyse`);
    const table = (await screen.findAllByRole('region', { name: nl.relations.tableTitle }, wait)).at(-1)!;
    await vi.waitFor(() => expect(within(table).getAllByRole('row').length).toBeGreaterThan(11), wait);
    const rows = within(table).getAllByRole('row').slice(1);
    // De natte week in de nagebootste verwachting: meer neerslag dan gewoonlijk, en dat helpt het bodemvocht.
    const row = rows.find((r) => r.textContent!.startsWith(`${nl.variables.precipitation.name} → ${nl.variables.soilMoisture.name}`))!;
    expect(row.textContent).toContain(nl.relations.effect.helps);
  });

  it('vergelijkt twee jaren over een deel van het jaar', { timeout: 60_000 }, async () => {
    open('/vergelijken?modus=jaren&v=precipitation&plek=punt~52.3,5.11,1000!Eerste&maanden=4-9');
    const table = await screen.findByRole('region', { name: nl.data.tableOf(nl.compare.tableTitle) }, wait);
    expect((screen.getByLabelText(nl.compare.fromMonth) as HTMLSelectElement).value).toBe('04');
    expect((screen.getByLabelText(nl.compare.toMonth) as HTMLSelectElement).value).toBe('09');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(within(row).getAllByRole('cell').at(-1)!.textContent).toBe('6');
  });
});

describe('wat speelt mee', () => {
  const daysFrom = (from: string, to: string, value: (d: string) => number) => {
    const out = [];
    for (let d = from; d < to; d = addDays(d, 1)) out.push({ observed_at: d, value: value(d) });
    return out;
  };
  /** Per maand een ander overschot, zodat er na het seizoen iets overblijft om te toetsen. */
  const surplus = (d: string) => ((Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7))) * 7 % 5) - 2;
  const show = async (soil: (d: string) => number, score = 20) => {
    const { Drivers } = await import('../src/features/dashboard/Relations');
    const { PreferencesProvider: Provider } = await import('../src/app/preferences');
    const now = today();
    const base = { source: 'openmeteo' as const, resolution_m: 9000, confidence_tier: 3 as const };
    const series = {
      waterBalance: { ...base, variable: 'waterBalance' as const, unit: 'mm', points: daysFrom('2019-01-01', now, surplus), outlook: daysFrom(now, addDays(now, 7), () => 6) },
      soilMoisture: { ...base, variable: 'soilMoisture' as const, unit: '%', points: daysFrom('2019-01-01', now, soil) },
    };
    const indicator = { id: 'soilMoisture', theme: 'soil' as const, variable: 'soilMoisture', method: 'baseline' as const, value: 18, score, previousScore: null, until: addDays(now, -1), normal: 25, years: 7, deviation: 2.5 };
    const health = { indicators: [indicator], window: 'week', weights: THEME_WEIGHTS } as unknown as Parameters<typeof Drivers>[0]['health'];
    render(<Provider><Drivers health={health} series={series} busy={false} /></Provider>);
  };

  it('zegt dat het waarschijnlijk beter wordt, en waardoor: via het verband dat hier gevonden is', async () => {
    // Bodemvocht volgt hier het overschot; dat is de komende week 6 mm per dag, veel meer dan nu.
    await show((d) => 25 + 2 * surplus(d));
    const block = screen.getByRole('region', { name: nl.relations.title });
    expect(block.textContent).toContain(`${nl.relations.verdict.better('komende week')}, ${nl.relations.because} ${nl.relations.changes.waterBalance.up}.`);
  });

  it('kijkt even ver vooruit als de score, met de echte waarde', async () => {
    const { Drivers } = await import('../src/features/dashboard/Relations');
    const { PreferencesProvider: Provider } = await import('../src/app/preferences');
    const now = today();
    const base = { source: 'cams' as const, resolution_m: 11000, confidence_tier: 3 as const, unit: 'µg/m³' };
    // Stikstofdioxide nu 30 µg/m³ (boven de daggrens 25), morgen volgens de verwachting 12: beter.
    const series = { nitrogenDioxide: { ...base, variable: 'nitrogenDioxide' as const, points: daysFrom(addDays(now, -30), now, () => 30), outlook: daysFrom(now, addDays(now, 4), () => 12) } };
    const indicator = { id: 'nitrogenDioxide', theme: 'air' as const, variable: 'nitrogenDioxide', method: 'norm' as const, value: 30, score: 64, previousScore: null, until: addDays(now, -1), reference: 25 };
    const health = { indicators: [indicator], window: 'day', weights: THEME_WEIGHTS } as unknown as Parameters<typeof Drivers>[0]['health'];
    render(<Provider><Drivers health={health} series={series} busy={false} /></Provider>);
    const block = screen.getByRole('region', { name: nl.relations.title });
    expect(block.textContent).toContain(`${nl.relations.now} 30,0 µg/m³ → komende dag ≈ 12,0 µg/m³ (${nl.relations.limit} 25,0 µg/m³)`);
    expect(block.textContent).toContain(`${nl.relations.verdict.better('komende dag')}.`);
    cleanup();
    // Morgen 29: dan verbetert het niet.
    render(<Provider><Drivers health={health} series={{ nitrogenDioxide: { ...series.nitrogenDioxide, outlook: daysFrom(now, addDays(now, 4), () => 29) } }} busy={false} /></Provider>);
    expect(screen.getByRole('region', { name: nl.relations.title }).textContent).toContain(`${nl.relations.verdict.same('komende dag')}.`);
  });

  it('noemt geen oorzaak als het verband hier niet te zien is, en niets als alles goed blijft', async () => {
    // Bodemvocht dat hier niets met het overschot te maken heeft (zoals water dat meteen wegzakt).
    const unrelated = (d: string) => 25 + Math.sin(Number(d.slice(8, 10)) * 1.3);
    await show(unrelated);
    expect(screen.getByRole('region', { name: nl.relations.title }).textContent).not.toContain(nl.relations.because);
    cleanup();
    await show(unrelated, 95);
    expect(screen.queryByRole('region', { name: nl.relations.title })).toBeNull();
  });
});

describe('score: laadcirkels en uitgevallen bronnen', () => {
  it('toont laadcirkels zolang de score rekent, en zegt welke bron niet antwoordt', { timeout: 60_000 }, async () => {
    // Lucht (CAMS en het meetstation) valt uit op een plek die nog niet in de browseropslag staat.
    vi.mocked(fetch).mockImplementation(async (url: RequestInfo | URL) => {
      const u = String(url);
      return (u.includes('air-quality-api') && !u.includes('current=')) || u.includes('api.luchtmeetnet.nl')
        ? new Response('stuk', { status: 404 }) : fakeFetch(u);
    });
    try {
      open(areaPath(pointRef(51.5, 4.5, 1000), 'Elders'));
      // Eerst rekent alles nog: een laadcirkel in de kopkaart en in de themategels.
      // In de kopkaart én in "Zo is de score opgebouwd".
      expect((await screen.findAllByText(`${nl.dash.scoreBusy}…`, {}, wait)).length).toBe(2);
      expect(screen.getAllByText(`${nl.dash.scoreBusyShort}…`).length).toBeGreaterThan(0);
      const failed = nl.dash.scoreFailed(nl.themes.air.toLowerCase());
      await screen.findByText((_, element) => element?.tagName === 'P' && !!element.textContent?.includes(failed), {}, wait);
      expect(screen.queryAllByText(`${nl.dash.scoreBusy}…`)).toEqual([]);
      // Biodiversiteit laadt los van de score en mag iets later klaar zijn.
      await vi.waitFor(() => expect(screen.queryAllByText(`${nl.dash.scoreBusyShort}…`)).toEqual([]), wait);
    } finally {
      vi.mocked(fetch).mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) => fakeFetch(String(url), init));
    }
  });
});

describe('vaste kleurschaal op de omgevingskaart', () => {
  it('houdt de schaal bij inzoomen en schuiven, en bepaalt hem opnieuw bij een andere meetwaarde of een ander moment', async () => {
    const { renderHook } = await import('@testing-library/react');
    const { useFixedScale, position } = await import('../src/features/dashboard/fixedScale');
    const { result, rerender } = renderHook(({ key, values }) => useFixedScale(key, values), {
      initialProps: { key: 'plek|temperature|now|12:00', values: [4, 6, 8, null] as (number | null)[] | null },
    });
    expect(result.current).toEqual({ min: 4, max: 8, below: false, above: false });
    // Inzoomen: een fijner raster met andere uitersten. De schaal blijft, de uitersten krijgen de kleur van het eind.
    rerender({ key: 'plek|temperature|now|12:00', values: [2, 5, 9] });
    expect(result.current).toEqual({ min: 4, max: 8, below: true, above: true });
    expect([2, 4, 6, 8, 9].map((v) => position(v, result.current!))).toEqual([0, 0, 0.5, 1, 1]);
    // Tijdens het laden (nog geen waarden) blijft de schaal staan.
    rerender({ key: 'plek|temperature|now|12:00', values: null });
    expect(result.current).toMatchObject({ min: 4, max: 8 });
    // Een andere meetwaarde, een ander moment of nieuwere gegevens: opnieuw bepalen.
    rerender({ key: 'plek|precipitation|now|12:00', values: [0, 1.5] });
    expect(result.current).toMatchObject({ min: 0, max: 1.5 });
    rerender({ key: 'plek|precipitation|2026-11-01|', values: [3, 12] });
    expect(result.current).toMatchObject({ min: 3, max: 12 });
    rerender({ key: 'plek|precipitation|now|13:00', values: [0.2, 0.4] });
    expect(result.current).toMatchObject({ min: 0.2, max: 0.4 });
  });
});
