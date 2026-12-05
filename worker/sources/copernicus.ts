/**
 * Copernicus Data Space (CDSE): het toegangstoken en de Statistical API voor Sentinel-2. Alleen gemiddelden per gebied,
 * geen beelden. Elke aanroep via guarded(); zie docs/decisions/022-satelliet.md.
 */
import { addDays } from '../../shared/dates';
import {
  estimateUnits, gridOf, parseStatistics, statisticsRequest, type Interval, type Shape,
} from '../../shared/satellite';
import { guarded, type GuardResult, type GuardStore } from '../lib/guard';

export const TOKEN_URL = 'https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token';
export const STATISTICS_URL = 'https://sh.dataspace.copernicus.eu/api/v1/statistics';
/** De rij in api_quota (CDSE: 10.000 aanvragen en 10.000 processing units per maand). */
export const SOURCE = 'copernicus-sh';
const DAY = 86_400;

export type CopernicusDeps = {
  store: GuardStore; clientId?: string; clientSecret?: string; fetch: typeof fetch; now: () => number;
};

/**
 * Het token blijft in het geheugen van de Worker tot een minuut voordat het verloopt, en wordt dan pas vernieuwd.
 * Nooit in de database, een antwoord of een log.
 */
let token: { value: string; until: number } | null = null;
export const forgetToken = () => { token = null; };

async function accessToken(deps: CopernicusDeps): Promise<string> {
  if (token && token.until > deps.now()) return token.value;
  const result = await guarded(deps.store, {
    key: `${SOURCE}:token`, source: SOURCE, ttlSeconds: 0, remember: false,
    request: (signal) => deps.fetch(TOKEN_URL, {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: deps.clientId!, client_secret: deps.clientSecret! }),
    }),
    parse: async (res) => {
      const json = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
      if (typeof json.access_token !== 'string') throw new Error('geen token');
      return { value: json.access_token, seconds: Number(json.expires_in) || 300 };
    },
  });
  if (result.state !== 'fresh' || !result.fetchedFromSource) throw new Error('geen token');
  token = { value: result.value.value, until: deps.now() + Math.max(60, result.value.seconds - 60) * 1000 };
  return token.value;
}

/** Korte, vaste sleutel voor een vorm: de eerste 10 bytes van de SHA-256. */
export async function shapeKey(shape: Shape): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(shape))));
  return [...hash.slice(0, 10)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export type YearStats = { intervals: Interval[]; metres: number; units: number | null };

/**
 * Eén jaar Sentinel-2 voor een vorm. Een afgelopen jaar blijft 180 dagen bewaard, het lopende jaar een dag
 * (docs/SPEC.md §4: Sentinel-droogte 24 uur per perceel).
 */
export async function yearStats(deps: CopernicusDeps, shape: Shape, year: number): Promise<GuardResult<YearStats>> {
  const today = new Date(deps.now()).toISOString().slice(0, 10);
  const current = year === Number(today.slice(0, 4));
  const from = `${year}-01-01`;
  const to = current ? addDays(today, 1) : `${year + 1}-01-01`;
  const grid = gridOf(shape);
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  return guarded<YearStats>(deps.store, {
    key: `${SOURCE}:s2:${await shapeKey(shape)}:${year}`,
    source: SOURCE,
    ttlSeconds: current ? DAY : 180 * DAY,
    cost: Math.ceil(estimateUnits(grid.pixels, days)),
    timeoutMs: 30_000,
    // Het token pas halen als de cache niets heeft.
    request: async (signal) => {
      const res = await deps.fetch(STATISTICS_URL, {
        method: 'POST', signal,
        headers: { Authorization: `Bearer ${await accessToken(deps)}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(statisticsRequest(shape, grid, from, to)),
      });
      if (res.status === 401) forgetToken();
      return res;
    },
    parse: async (res) => ({
      intervals: parseStatistics(await res.json(), grid),
      metres: grid.metres,
      units: Number(res.headers.get('x-processingunits-spent')) || null,
    }),
  });
}
