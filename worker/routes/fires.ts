/** GET /api/fires?bbox=zuid,west,noord,oost – actieve branden van de laatste tien dagen (NASA FIRMS), via de budgetbewaking. */
import { Hono } from 'hono';
import { isFiresBox } from '../../shared/fires';
import type { Bbox } from '../../shared/geo';
import { FIRMS_SATELLITES, fireBlocks, firesIn, type FirmsDeps } from '../sources/firms';

type Env = { Variables: { fires: FirmsDeps } };

const UNAVAILABLE = {
  quota: 'De limiet voor NASA FIRMS is bereikt. Probeer het later opnieuw.',
  upstream: 'NASA FIRMS is nu niet bereikbaar.',
  store: 'De budgetbewaking is niet bereikbaar.',
} as const;

export const fires = new Hono<Env>();

fires.get('/', async (c) => {
  const deps = c.get('fires');
  if (!deps.key) return c.json({ error: 'Brandhaarden zijn niet ingesteld.', reason: 'off' }, 503);
  const raw = c.req.query('bbox') ?? '';
  const parts = raw.length <= 60 ? raw.split(',').map(Number) : [];
  const box: Bbox | null = parts.length === 4 ? [[parts[0], parts[1]], [parts[2], parts[3]]] : null;
  if (!box || !isFiresBox(box)) {
    return c.json({ error: 'Geef bbox=zuid,west,noord,oost op een raster van 0,05°, hoogstens 3° per zijde.' }, 400);
  }
  const { from, to, blocks } = fireBlocks(deps.now());
  const results = await Promise.all(FIRMS_SATELLITES.flatMap((satellite) => blocks.map((block) => firesIn(deps, box, satellite, block))));
  // Een ontbrekend blok zou te weinig branden geven: dan liever geen antwoord.
  const failed = results.find((r) => r.state === 'unavailable');
  if (failed?.state === 'unavailable') return c.json({ error: UNAVAILABLE[failed.reason], reason: failed.reason }, 503);
  const list = results.flatMap((r) => r.value ?? []).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  return c.json(
    { source: 'NASA FIRMS', from, to, fires: list, stale: results.some((r) => r.state === 'stale') },
    200, { 'Cache-Control': 'public, max-age=900' },
  );
});
