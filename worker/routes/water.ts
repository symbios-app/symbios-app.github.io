/** GET /api/water/:code – de laatste meting bij een meetpunt van Rijkswaterstaat, via de budgetbewaking. */
import { Hono } from 'hono';
import { latestAt, waterPoint, type RwsDeps } from '../sources/rws';

type Env = { Variables: { water: RwsDeps } };

const UNAVAILABLE = {
  quota: 'De daglimiet voor Rijkswaterstaat is bereikt. Probeer het later opnieuw.',
  upstream: 'Rijkswaterstaat is nu niet bereikbaar.',
  store: 'De budgetbewaking is niet bereikbaar.',
} as const;

export const water = new Hono<Env>();

water.get('/:code', async (c) => {
  const code = c.req.param('code');
  const point = code.length <= 80 ? waterPoint(code) : undefined;
  if (!point) return c.json({ error: 'Onbekend meetpunt.' }, 404);
  const result = await latestAt(c.get('water'), point);
  if (result.state === 'unavailable') return c.json({ error: UNAVAILABLE[result.reason], reason: result.reason }, 503);
  return c.json(
    { code: point.code, name: point.name, source: 'Rijkswaterstaat', readings: result.value, stale: result.state === 'stale' },
    200, { 'Cache-Control': 'no-store' },
  );
});
