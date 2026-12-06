/** POST /api/satellite – Sentinel-2-gemiddelden voor een gebied en een jaar, via de budgetbewaking. */
import { Hono } from 'hono';
import { SATELLITE_START, checkShape, type Shape } from '../../shared/satellite';
import { yearStats, type CopernicusDeps } from '../sources/copernicus';

type Env = { Variables: { satellite: CopernicusDeps } };

const UNAVAILABLE = {
  quota: 'De daglimiet voor Copernicus is bereikt. Probeer het morgen opnieuw.',
  upstream: 'Copernicus is nu niet bereikbaar.',
  store: 'De budgetbewaking is niet bereikbaar.',
} as const;

export const satellite = new Hono<Env>();

satellite.post('/', async (c) => {
  const deps = c.get('satellite');
  if (!deps.clientId || !deps.clientSecret) return c.json({ error: 'Copernicus is nog niet ingesteld.', reason: 'config' }, 503);
  // Alleen JSON: een andere site kan dat niet zonder voorafgaande toestemming (die de Worker nooit geeft).
  if (!/^application\/json\b/i.test(c.req.header('Content-Type') ?? '')) {
    return c.json({ error: 'Stuur JSON (Content-Type: application/json).' }, 415);
  }
  let body: { shape?: unknown; year?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Stuur JSON: { "shape": …, "year": … }.' }, 400);
  }
  const thisYear = new Date(deps.now()).getUTCFullYear();
  const year = Number(body?.year);
  if (!Number.isInteger(year) || year < SATELLITE_START || year > thisYear) {
    return c.json({ error: `Kies een jaar van ${SATELLITE_START} tot en met ${thisYear}.` }, 400);
  }
  let shape: Shape;
  try {
    shape = checkShape(body?.shape);
  } catch (e) {
    return c.json({ error: (e as Error).message }, 400);
  }
  const result = await yearStats(deps, shape, year);
  if (result.state === 'unavailable') return c.json({ error: UNAVAILABLE[result.reason], reason: result.reason }, 503);
  return c.json(
    { year, source: 'Copernicus Sentinel-2 L2A', ...result.value, stale: result.state === 'stale' },
    200, { 'Cache-Control': 'no-store' },
  );
});
