/** GET /api/air?lat=&lon= – daggemiddelden NO₂ en PM2,5 bij het dichtstbijzijnde meetstation (OpenAQ), via de budgetbewaking. */
import { Hono } from 'hono';
import { pickStations, sensorDays, stationsNear, type OpenAqDeps } from '../sources/openaq';

type Env = { Variables: { air: OpenAqDeps } };

const UNAVAILABLE = {
  quota: 'De limiet voor OpenAQ is bereikt. Probeer het later opnieuw.',
  upstream: 'OpenAQ is nu niet bereikbaar.',
  store: 'De budgetbewaking is niet bereikbaar.',
} as const;

const coordinate = (raw: string | undefined, max: number) => {
  const v = raw !== undefined && raw.length <= 20 ? Number(raw) : NaN;
  return Number.isFinite(v) && Math.abs(v) <= max ? v : null;
};

export const air = new Hono<Env>();

air.get('/', async (c) => {
  const deps = c.get('air');
  if (!deps.key) return c.json({ error: 'Meetstations zijn niet ingesteld.', reason: 'off' }, 503);
  const lat = coordinate(c.req.query('lat'), 90);
  const lon = coordinate(c.req.query('lon'), 180);
  if (lat === null || lon === null) return c.json({ error: 'Geef lat (−90 tot 90) en lon (−180 tot 180).' }, 400);
  const found = await stationsNear(deps, lat, lon);
  if (found.state === 'unavailable') return c.json({ error: UNAVAILABLE[found.reason], reason: found.reason }, 503);
  const picks = pickStations(found.value, { lat, lon }, deps.now());
  const days = await Promise.all(picks.map((p) => sensorDays(deps, p.sensor)));
  const stations = picks.flatMap((p, i) => {
    const d = days[i];
    return d.state === 'unavailable' || !d.value.length ? [] : [{
      variable: p.variable, id: p.station.id, name: p.station.name, provider: p.station.provider,
      lat: p.station.lat, lon: p.station.lon, km: +p.km.toFixed(1), unit: 'µg/m³', points: d.value,
    }];
  });
  // Stations gevonden maar geen enkele reeks: dan is de bron niet bereikbaar, niet "geen station".
  const failed = days.find((d) => d.state === 'unavailable');
  if (failed?.state === 'unavailable' && !stations.length) return c.json({ error: UNAVAILABLE[failed.reason], reason: failed.reason }, 503);
  const stale = found.state === 'stale' || days.some((d) => d.state === 'stale');
  return c.json({ source: 'OpenAQ', stations, stale }, 200, { 'Cache-Control': 'public, max-age=1800' });
});
