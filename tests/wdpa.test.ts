// @vitest-environment jsdom
// Beschermde gebieden wereldwijd (WDPA): uitlezen, grenzen, tegels en de bronvermelding. Nagebootste kaartdienst.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { areasAt, resolveArea } from '../src/data/areas';
import { offsetFor, parseSites, releaseOf, releaseText, toSitePolygons, WDPA } from '../src/data/live/wdpa';
import { protectedTileUrl } from '../src/features/map/protectedLayer';
import { fakeFetch, YELLOWSTONE } from './fakeSources';

beforeAll(() => { vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => fakeFetch(String(url), init))); });
afterAll(() => vi.unstubAllGlobals());

describe('WDPA', () => {
  it('leest gebieden: één per site_id, Engelse naam, zonder voorstellen en zonder lege IUCN-categorie', () => {
    const sites = parseSites([
      { attributes: { site_id: 1, name: 'Klein', name_eng: null, desig_eng: 'Nature Reserve', iucn_cat: 'Not Reported', iso3: 'FRA', gis_area: 2 } },
      { attributes: { site_id: 2, name: 'Parc', name_eng: 'Big Park', desig_eng: 'National Park', iucn_cat: 'II', iso3: 'FRA', gis_area: 900 } },
      { attributes: { site_id: 2, name: 'Parc', name_eng: 'Big Park', desig_eng: 'National Park', iucn_cat: 'II', iso3: 'FRA', gis_area: 900 } },
      { attributes: { site_id: 3, name: 'Plan', desig_eng: 'Nature Reserve', status: 'Proposed', gis_area: 5 } },
      { attributes: { site_id: 'x', name: 'Kapot' } },
    ]);
    expect(sites.map((s) => [s.id, s.name, s.iucn])).toEqual([[2, 'Big Park', 'II'], [1, 'Klein', null]]);
  });

  it('maakt van de grens veelhoeken binnen het puntenbudget, ook bij een MultiPolygon', () => {
    const ring = Array.from({ length: 2001 }, (_, i) => {
      const a = (i / 2000) * 2 * Math.PI;
      return [5 + 0.2 * Math.cos(a) + 0.001 * Math.sin(40 * a), 52 + 0.1 * Math.sin(a)] as [number, number];
    });
    const polygons = toSitePolygons([{ geometry: { type: 'MultiPolygon', coordinates: [[ring], [ring.map(([x, y]) => [x + 1, y])]] } }], 500);
    expect(polygons).toHaveLength(2);
    expect(polygons.flat().reduce((n, r) => n + r.length, 0)).toBeLessThanOrEqual(500);
    expect(offsetFor(1)).toBeCloseTo(0.0002);
    expect(offsetFor(10_000)).toBe(0.005);
  });

  it('leest maand en jaar van de uitgave voor de bronvermelding', () => {
    expect(releaseOf('UNEP-WCMC and IUCN (2026), Protected Planet [On-line], [December 2026], Cambridge')).toBe('2026-12');
    expect(releaseOf('geen datum')).toBeNull();
    expect(releaseText('2026-12', 'nl-NL')).toBe('december 2026');
    expect(releaseText('2026-03', 'en-GB')).toBe('March 2026');
  });

  it('vraagt tot zoom 12 de gecachte tegels, daarboven een afbeelding van precies die tegel', () => {
    expect(protectedTileUrl(12, 22, 6)).toBe(`${WDPA}/tile/6/22/12`);
    const url = new URL(protectedTileUrl(0, 0, 13));
    expect(url.pathname.endsWith('/export')).toBe(true);
    const [w, s, e, n] = url.searchParams.get('bbox')!.split(',').map(Number);
    expect(w).toBeCloseTo(-20037508.34, 1);
    expect(n).toBeCloseTo(20037508.34, 1);
    expect(e - w).toBeCloseTo(n - s, 1);
    expect(e - w).toBeCloseTo((2 * 20037508.34) / 2 ** 13, 1);
  });

  it('vindt overal beschermde gebieden op een punt; in NL zonder de Natura 2000-dubbelingen van PDOK', async () => {
    const world = await areasAt(YELLOWSTONE.lat, YELLOWSTONE.lon);
    expect(world.map((a) => [a.ref, a.kind, a.designation])).toEqual([
      ['wdpa~2013', 'protected', 'World Heritage Site (natural or mixed)'],
      ['wdpa~377207', 'protected', 'National Park'],
    ]);
    const dutch = await areasAt(52.29, 5.11);
    expect(dutch.map((a) => a.ref)).toEqual(['n2000~Naardermeer', 'wdpa~556']);
  });

  it('opent een WDPA-gebied met zijn grens en soort bescherming', async () => {
    const area = await resolveArea(`wdpa~${YELLOWSTONE.id}`);
    expect(area).toMatchObject({ kind: 'protected', name: 'Yellowstone', designation: 'National Park' });
    expect(area.ha).toBeGreaterThan(100_000);
    await expect(resolveArea('wdpa~999')).rejects.toThrow();
    await expect(resolveArea('wdpa~12ab')).rejects.toThrow();
  });
});
