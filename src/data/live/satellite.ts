// Sentinel-2 (groenheid en kroonvocht) via onze eigen Worker: de Copernicus-sleutels staan alleen daar
// (docs/decisions/022-satelliet.md). Per jaar één aanvraag; afgelopen jaren lang bewaard, het lopende jaar een dag.
import { SATELLITE_START, monthlyIndices, shapeOf, type Interval } from '../../../shared/satellite';
import type { Area, Series } from '../types';
import { DAY, SourceError, cached, request } from './http';
import { series } from './weather';

type Year = { intervals: Interval[]; metres: number };

let ready: Promise<boolean> | undefined;
/**
 * Staat de koppeling aan? /api/health zegt alleen óf de sleutels er zijn (geen aanroep naar buiten). Zonder Worker,
 * zoals bij `vite preview`, komt er geen JSON en dus nee.
 */
export function satelliteReady(): Promise<boolean> {
  ready ??= fetch('/api/health')
    .then((r) => r.json())
    .then((h) => Boolean(h?.secrets?.WORKER_TOKEN && h.secrets.COPERNICUS_CLIENT_ID && h.secrets.COPERNICUS_CLIENT_SECRET))
    .catch(() => false);
  return ready;
}

function loadYear(area: Area, year: number, current: boolean): Promise<Year> {
  return cached(`satelliet:${area.ref}:${year}`, current ? DAY : 90 * DAY, async () => {
    // Niet opnieuw proberen: een 503 is hier meestal de daglimiet.
    const res = await request('symbios', '/api/satellite', {
      retries: 0,
      init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shape: shapeOf(area.polygons), year }) },
    });
    const json = (await res.json()) as Year;
    return { intervals: json.intervals, metres: json.metres };
  });
}

/**
 * Maandwaarden van NDVI en NDMI sinds 2017. Jaren die niet lukken (bijvoorbeeld de daglimiet) ontbreken; lukt geen
 * enkel jaar, dan is de bron niet bereikbaar. `null` als de koppeling (nog) niet aanstaat.
 */
export async function loadSatellite(area: Area, today: string): Promise<Series[] | null> {
  if (!(await satelliteReady())) return null;
  const last = Number(today.slice(0, 4));
  const years = Array.from({ length: last - SATELLITE_START + 1 }, (_, i) => SATELLITE_START + i);
  const results = await Promise.allSettled(years.map((y) => loadYear(area, y, y === last)));
  const found = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (!found.length) {
    const failure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')?.reason;
    throw failure instanceof SourceError ? failure : new SourceError('symbios', null, 'unreachable');
  }
  const months = monthlyIndices(found.flatMap((y) => y.intervals));
  const metres = Math.max(...found.map((y) => y.metres));
  return (['ndvi', 'ndmi'] as const).map((id) => ({
    ...series(id, months.map((m) => ({ observed_at: `${m.month}-01`, value: m[id] }))),
    resolution_m: metres,
  }));
}
