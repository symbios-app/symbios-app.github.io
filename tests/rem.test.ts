import { afterEach, describe, expect, it, vi } from 'vitest';
import { request } from '../src/data/live/http';
import { loadObservations, loadSpeciesYears } from '../src/data/live/gbif';
import type { Area } from '../src/data/types';
import { TODAY, fakeFetch } from './fakeSources';

afterEach(() => vi.unstubAllGlobals());

describe('de rem per bron', () => {
  it('laat na een 429 de hele rij wachten, niet alleen die ene aanvraag', { timeout: 15_000 }, async () => {
    const sent: number[] = [];
    vi.stubGlobal('fetch', vi.fn(async () => {
      sent.push(Date.now());
      return sent.length === 1
        ? new Response('', { status: 429, headers: { 'Retry-After': '1' } })
        : new Response('{}', { status: 200 });
    }));
    // WDPA: 300 ms tussen aanvragen, twee tegelijk. De tweede stond al te wachten toen de eerste 429 kreeg.
    const answers = await Promise.all([1, 2, 3].map((n) => request('wdpa', `https://example.org/${n}`)));
    expect(answers.every((r) => r.ok)).toBe(true);
    expect(sent).toHaveLength(4);
    expect(sent[1] - sent[0]).toBeGreaterThanOrEqual(950);
    // Daarna één tegelijk, met ruimere tussenpozen.
    expect(sent[3] - sent[2]).toBeGreaterThanOrEqual(1900);
  });

  it('laat wat de score nodig heeft voorgaan in de rij, en wat verderop staat achteraan', { timeout: 15_000 }, async () => {
    const sent: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      sent.push(new URL(url).pathname.slice(1));
      return new Response('{}', { status: 200 });
    }));
    // USGS: één tegelijk. De eerste gaat meteen; daarna de hoge voorrang, dan de gewone, dan de lage, elk op volgorde.
    await Promise.all([
      request('usgs', 'https://example.org/eerst'),
      request('usgs', 'https://example.org/laag', { priority: 'low' }),
      request('usgs', 'https://example.org/gewoon'),
      request('usgs', 'https://example.org/hoog1', { priority: 'high' }),
      request('usgs', 'https://example.org/hoog2', { priority: 'high' }),
    ]);
    expect(sent).toEqual(['eerst', 'hoog1', 'hoog2', 'gewoon', 'laag']);
  });

  it('haalt waarnemingen en soorten per jaar met dezelfde aanvraag bij GBIF', { timeout: 30_000 }, async () => {
    const fetched = vi.fn(async (url: string, init?: RequestInit) => fakeFetch(String(url), init));
    vi.stubGlobal('fetch', fetched);
    const ring = [[5.1, 52.3], [5.12, 52.3], [5.12, 52.32], [5.1, 52.32], [5.1, 52.3]];
    const area = { ref: 'punt~52.31,5.11,1000', polygons: [[ring]] } as unknown as Area;
    const [observations, species] = await Promise.all([loadObservations(area, TODAY), loadSpeciesYears(area, TODAY)]);
    const years = Number(TODAY.slice(0, 4)) - 2016 + 1;
    expect(species[0].points).toHaveLength(years);
    expect(observations[0].points.length).toBeGreaterThan(12 * (years - 1));
    // Eén aanvraag per jaar, plus één om te zien of er gehouden of gekweekte waarnemingen zijn.
    expect(fetched.mock.calls.filter(([url]) => String(url).includes('/occurrence/search'))).toHaveLength(years + 1);
  });
});
