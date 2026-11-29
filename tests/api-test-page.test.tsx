// @vitest-environment jsdom
// Bewaakt dat de API-testpagina blijft werken: elk tabblad opent zonder fout, en het oude adres blijft
// doorverwijzen. Externe bronnen worden niet aangeroepen.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const file = (path: string) => resolve(__dirname, '..', path);
const TABS = ['Open-Meteo', 'SoilGrids', 'Natura 2000', 'BRO grondwater', 'Peilbuizen', 'Luchtmeetnet', 'Biodiversiteit', 'Bostype (BGT)', 'KNMI', 'Combineren'];

describe('API-testpagina', () => {
  beforeAll(async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    document.body.innerHTML = '<div id="root"></div>';
    await act(async () => { await import('../src/apitest/main'); });
  });
  afterAll(() => vi.unstubAllGlobals());

  it('toont alle tabbladen en de weg terug', () => {
    const nav = screen.getByRole('navigation');
    expect(within(nav).getAllByRole('button').map((b) => b.textContent)).toEqual(TABS);
    expect(screen.getByRole('link', { name: 'Terug naar Symbios' }).getAttribute('href')).toBe('/developers');
  });

  it.each(TABS)('opent tabblad %s zonder fout', async (tab) => {
    const nav = screen.getByRole('navigation');
    await act(async () => { fireEvent.click(within(nav).getByRole('button', { name: tab })); });
    expect(screen.queryByText(/Er ging iets mis in dit tabblad/)).toBeNull();
    expect(within(nav).getByRole('button', { name: tab }).className).toBe('on');
  });

  it('heeft een eigen ingang in de build en stuurt oude adressen door', () => {
    expect(readFileSync(file('vite.config.ts'), 'utf8')).toContain("'developers/api-test.html'");
    expect(existsSync(file('developers/api-test.html'))).toBe(true);
    expect(readFileSync(file('developers/api-test.html'), 'utf8')).toContain('/src/apitest/main.tsx');
    const redirects = readFileSync(file('public/_redirects'), 'utf8');
    for (const old of ['/apitest', '/apitest.html']) {
      expect(redirects).toContain(`${old} /developers/api-test 301`);
    }
  });
});
