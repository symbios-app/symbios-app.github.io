// Kleurvlakken voor Open-Meteo: meetpunten op een vast raster; alleen ontbrekende punten worden opgehaald.
import L from 'leaflet';
import { focusBounds, inFocus } from './areas';
import { fixedGrid, readPoint, writePoints } from './heatGrid';
import type { Scale } from './palette';
import type { Mode } from './OpenMeteo';

const PIXELS = 512; // beeldpunten van het vloeiende kleurbeeld
const CHUNK = 100; // de hoogte-API neemt maximaal 100 coördinaten per aanvraag
const MINUTE = 60_000;

export type Result = {
  key: string; variable: string; label: string; unit: string; min: number; max: number;
  cells: { bounds: [[number, number], [number, number]]; value: number }[];
  grid: (number | null)[]; rows: number; cols: number; // rij 0 = zuid
  bounds: [[number, number], [number, number]];
  fetched: number; cached: number; mean: number;
};

export async function load(map: L.Map, mode: Mode, variable: string, date: string, size: number): Promise<Result> {
  const view = focusBounds() ?? map.getBounds();
  const raster = fixedGrid({ south: view.getSouth(), west: view.getWest(), north: view.getNorth(), east: view.getEast() }, size);

  const params: Record<string, string> = {};
  let kind: 'elevation' | 'current' | 'hourly' | 'daily' = 'current';
  let moment = 'nu';
  const models = mode.params?.models;
  if (variable === 'elevation') {
    kind = 'elevation';
    moment = 'maaiveld';
  } else if (mode.range) {
    kind = 'daily';
    // De klimaatmodellen hebben geen waarde op de allerlaatste dag: neem de zomer ervoor.
    moment = models ? `${Number(date.slice(0, 4)) - 1}-07-01` : date;
    Object.assign(params, { daily: variable, start_date: moment, end_date: moment });
    if (models) params.models = models.split(',')[0];
  } else if (mode.group === 'daily') {
    kind = 'daily';
    moment = 'vandaag';
    Object.assign(params, { daily: variable, forecast_days: '1' });
  } else if (models) {
    kind = 'hourly';
    Object.assign(params, { hourly: variable, models, forecast_days: '1' });
  } else {
    params.current = variable;
  }

  const hour = new Date().getUTCHours();
  // Wat de waarde bepaalt; dag en uur erin, zodat "vandaag" niet de waarde van gisteren toont.
  const when = kind === 'hourly' ? new Date().toISOString().slice(0, 13) : moment === 'vandaag' ? new Date().toISOString().slice(0, 10) : moment;
  const keys = raster.points.map((p) => `${mode.url}|${variable}|${params.models ?? ''}|${when}|${p.lat},${p.lon}`);
  const known = keys.map((k) => readPoint(k));
  const missing = known.flatMap((v, i) => (v ? [] : [i]));

  for (let from = 0; from < missing.length; from += CHUNK) {
    const part = missing.slice(from, from + CHUNK);
    const query = new URLSearchParams({
      latitude: part.map((i) => raster.points[i].lat).join(','),
      longitude: part.map((i) => raster.points[i].lon).join(','),
      ...params,
    });
    // Niet via getJson: die bewaart antwoorden zolang de pagina open is, ook na de vervaltijd.
    const response = await fetch(`${mode.url}?${query.toString().replace(/%2C/g, ',')}`);
    if (response.status === 429) throw new Error('De limiet van Open-Meteo is bereikt. Wacht een uur (of tot morgen bij de daglimiet).');
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const json = await response.json();
    const results: any[] = Array.isArray(json) ? json : [json];
    const fresh = part.map((i, n): [string, number | null, string] => {
      const raw = kind === 'elevation' ? json.elevation[n]
        : kind === 'current' ? results[n].current?.[variable]
          : results[n][kind]?.[variable]?.[kind === 'hourly' ? hour : 0];
      const value = typeof raw === 'number' ? raw : null;
      const unit = kind === 'elevation' ? 'm' : results[n][`${kind}_units`]?.[variable] ?? '';
      known[i] = { value, unit };
      return [keys[i], value, unit];
    });
    writePoints(fresh, kind === 'elevation' ? 30 * 24 * 60 * MINUTE : 15 * MINUTE);
  }

  const values = known.map((k) => k?.value ?? null);
  const cells = raster.points.flatMap((p, i) => (values[i] == null ? [] : [{
    bounds: [[p.lat - raster.dLat / 2, p.lon - raster.dLon / 2], [p.lat + raster.dLat / 2, p.lon + raster.dLon / 2]] as [[number, number], [number, number]],
    value: values[i] as number,
  }]));
  if (!cells.length) throw new Error('Geen getallen om op de kaart te kleuren voor deze variabele of dit gebied.');
  // Met "alleen mijn gebied" tellen de punten binnen de grens (bij een heel klein gebied: alle).
  const inside = cells.filter((c) => inFocus((c.bounds[0][0] + c.bounds[1][0]) / 2, (c.bounds[0][1] + c.bounds[1][1]) / 2));
  const shown = inside.length ? inside : cells;
  const all = shown.map((c) => c.value);
  return {
    key: `${mode.name}|${variable}`, variable, label: `${variable} (${moment})`, unit: known[0]?.unit ?? '',
    min: Math.min(...all), max: Math.max(...all), cells: shown, mean: +(all.reduce((a, b) => a + b, 0) / all.length).toFixed(2),
    grid: values, rows: raster.rows, cols: raster.cols, bounds: raster.bounds,
    fetched: missing.length, cached: keys.length - missing.length,
  };
}

/** Vloeiend kleurbeeld: tussen de meetpunten wordt lineair geïnterpoleerd (geen extra metingen). */
export function image(r: Result, sc: Scale) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PIXELS;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(PIXELS, PIXELS);
  const clamp = (v: number, n: number) => Math.max(0, Math.min(n - 1, v));
  for (let py = 0; py < PIXELS; py++) {
    const y = clamp((1 - (py + 0.5) / PIXELS) * r.rows - 0.5, r.rows);
    for (let px = 0; px < PIXELS; px++) {
      const x = clamp(((px + 0.5) / PIXELS) * r.cols - 0.5, r.cols);
      // Geen kleur waar het dichtstbijzijnde meetpunt geen waarde heeft.
      if (r.grid[Math.round(y) * r.cols + Math.round(x)] == null) continue;
      let sum = 0, weight = 0;
      for (const row of [Math.floor(y), Math.ceil(y)]) {
        for (const col of [Math.floor(x), Math.ceil(x)]) {
          const v = r.grid[row * r.cols + col];
          const w = (1 - Math.abs(y - row) || 1e-6) * (1 - Math.abs(x - col) || 1e-6);
          if (v != null) { sum += v * w; weight += w; }
        }
      }
      img.data.set(sc.color(sum / weight), (py * PIXELS + px) * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

export function draw(group: L.LayerGroup, r: Result, sc: Scale, opacity: number) {
  L.imageOverlay(image(r, sc), r.bounds, { opacity }).addTo(group);
  // Onzichtbare vakken voor de waarde bij aanwijzen.
  r.cells.forEach((c) => L.rectangle(c.bounds, { stroke: false, fillOpacity: 0 })
    .bindTooltip(`${c.value} ${r.unit}`, { sticky: true }).addTo(group));
}
