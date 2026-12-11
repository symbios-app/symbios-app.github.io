/**
 * NASA FIRMS: actieve branden van VIIRS op NOAA-20 en NOAA-21 (375 m, bijna realtime; SPEC §1.12). Zie
 * docs/decisions/031-wereldwijd-meer-bronnen.md.
 *  Adres:     https://firms.modaps.eosdis.nasa.gov/api/area/csv/{MAP_KEY}/{BRON}/{west,zuid,oost,noord}/{1..5 dagen}/{datum}
 *  Sleutel:   MAP_KEY in het adres (Worker-secret FIRMS_MAP_KEY; gratis via firms.modaps.eosdis.nasa.gov/api/map_key).
 *             Het adres wordt daarom nergens gelogd.  CORS: niet gemeld; via de Worker vanwege de sleutel.
 *  Limiet:    5000 transacties per 10 minuten per MAP_KEY; meer dagen tellen als meer transacties. api_quota 'firms'.
 *  Licentie:  NASA-gegevens, vrij te gebruiken; vermelden: NASA FIRMS (LANCE).
 *  Metingen:  alleen betrouwbaarheid nominaal of hoog. Tier 2 (satellietdetectie, 375 m).
 * Per kader (0,05°-raster) en per blok van vijf dagen: het lopende blok een halfuur bewaard, het vorige twee dagen.
 */
import { addDays } from '../../shared/dates';
import { FIRE_DAYS, FIRMS_DAY_RANGE, parseFirmsCsv, type Fire } from '../../shared/fires';
import type { Bbox } from '../../shared/geo';
import { guarded, type GuardResult, type GuardStore } from '../lib/guard';

export const FIRMS_API = 'https://firms.modaps.eosdis.nasa.gov/api/area/csv';
/** Geen Suomi NPP en MODIS (SPEC §1.12). */
export const FIRMS_SATELLITES = ['VIIRS_NOAA20_NRT', 'VIIRS_NOAA21_NRT'] as const;
export const CURRENT_TTL = 1800;
export const PAST_TTL = 2 * 86400;

export type FirmsDeps = { store: GuardStore; fetch: typeof fetch; now: () => number; key?: string };

/** Twee blokken van vijf dagen tot en met vandaag (UTC). */
export function fireBlocks(now: number) {
  const today = new Date(now).toISOString().slice(0, 10);
  const from = addDays(today, -(FIRE_DAYS - 1));
  return { from, to: today, blocks: [{ start: from, current: false }, { start: addDays(from, FIRMS_DAY_RANGE), current: true }] };
}

export function firesIn(deps: FirmsDeps, [[s, w], [n, e]]: Bbox, satellite: string, block: { start: string; current: boolean }):
  Promise<GuardResult<Fire[]>> {
  const area = [w, s, e, n].map((x) => x.toFixed(2)).join(',');
  return guarded(deps.store, {
    key: `firms:${satellite}:${block.start}:${area}`,
    source: 'firms',
    ttlSeconds: block.current ? CURRENT_TTL : PAST_TTL,
    // Elke dag in het blok telt als een transactie.
    cost: FIRMS_DAY_RANGE,
    request: (signal) => deps.fetch(`${FIRMS_API}/${deps.key ?? ''}/${satellite}/${area}/${FIRMS_DAY_RANGE}/${block.start}`, { signal }),
    parse: async (res) => parseFirmsCsv(await res.text()),
  });
}
