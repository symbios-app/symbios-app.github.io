// Kleurvlakken voor Open-Meteo: een raster van punten over het zichtbare kaartbeeld, in één request.
import L from 'leaflet';
import { getJson, heatColor, scale } from './shared';
import type { Mode } from './OpenMeteo';

// 16 × 16 = 256 locaties; Open-Meteo telt elke locatie als een call (max. 600 per minuut).
const N = 16;
const PIXELS = 512; // beeldpunten van het vloeiende kleurbeeld

export type Result = {
  key: string; label: string; unit: string; min: number; max: number;
  cells: { bounds: [[number, number], [number, number]]; value: number }[];
  grid: (number | null)[]; // N × N, rij 0 = zuid
  bounds: [[number, number], [number, number]];
};

export async function load(map: L.Map, mode: Mode, variable: string, date: string): Promise<Result> {
  const view = map.getBounds();
  const dLat = (view.getNorth() - view.getSouth()) / N;
  const dLon = (view.getEast() - view.getWest()) / N;
  const grid = Array.from({ length: N * N }, (_, k) => ({
    lat: view.getSouth() + dLat * (Math.floor(k / N) + 0.5),
    lon: view.getWest() + dLon * ((k % N) + 0.5),
  }));

  const p = new URLSearchParams({
    latitude: grid.map((g) => g.lat.toFixed(4)).join(','),
    longitude: grid.map((g) => g.lon.toFixed(4)).join(','),
  });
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
    p.set('daily', variable);
    p.set('start_date', moment);
    p.set('end_date', moment);
    if (models) p.set('models', models.split(',')[0]);
  } else if (mode.group === 'daily') {
    kind = 'daily';
    moment = 'vandaag';
    p.set('daily', variable);
    p.set('forecast_days', '1');
  } else if (models) {
    kind = 'hourly';
    p.set('hourly', variable);
    p.set('models', models);
    p.set('forecast_days', '1');
  } else {
    p.set('current', variable);
  }

  const request = (params: URLSearchParams) => getJson(`${mode.url}?${params.toString().replace(/%2C/g, ',')}`);
  let json: any;
  if (kind === 'elevation') {
    // De hoogte-API neemt maximaal 100 coördinaten per aanvraag.
    const parts = await Promise.all([0, 100, 200].map((from) => request(new URLSearchParams({
      latitude: grid.slice(from, from + 100).map((g) => g.lat.toFixed(4)).join(','),
      longitude: grid.slice(from, from + 100).map((g) => g.lon.toFixed(4)).join(','),
    }))));
    json = { elevation: parts.flatMap((part) => part.elevation) };
  } else {
    json = await request(p);
  }
  const hour = new Date().getUTCHours();
  const results: any[] = Array.isArray(json) ? json : [json];
  const values: unknown[] = kind === 'elevation' ? json.elevation
    : results.map((r) => (kind === 'current' ? r.current?.[variable]
      : r[kind]?.[variable]?.[kind === 'hourly' ? hour : 0]));

  const cells = grid.flatMap((g, k) => (typeof values[k] === 'number' ? [{
    bounds: [[g.lat - dLat / 2, g.lon - dLon / 2], [g.lat + dLat / 2, g.lon + dLon / 2]] as [[number, number], [number, number]],
    value: values[k] as number,
  }] : []));
  if (!cells.length) throw new Error('Geen getallen om op de kaart te kleuren voor deze variabele of dit gebied.');
  const all = cells.map((c) => c.value);
  const unit = kind === 'elevation' ? 'm' : results[0][`${kind}_units`]?.[variable] ?? '';
  return {
    key: `${mode.name}|${variable}`, label: `${variable} (${moment})`, unit,
    min: Math.min(...all), max: Math.max(...all), cells,
    grid: values.map((v) => (typeof v === 'number' ? v : null)),
    bounds: [[view.getSouth(), view.getWest()], [view.getNorth(), view.getEast()]],
  };
}

/** Vloeiend kleurbeeld: tussen de meetpunten wordt lineair geïnterpoleerd (geen extra metingen). */
function image(r: Result) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PIXELS;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(PIXELS, PIXELS);
  const colors = Array.from({ length: 256 }, (_, i) => {
    const hex = parseInt(heatColor(i / 255).slice(1), 16);
    return [hex >> 16, (hex >> 8) & 255, hex & 255];
  });
  const clamp = (v: number) => Math.max(0, Math.min(N - 1, v));
  for (let py = 0; py < PIXELS; py++) {
    const y = clamp((1 - (py + 0.5) / PIXELS) * N - 0.5);
    for (let px = 0; px < PIXELS; px++) {
      const x = clamp(((px + 0.5) / PIXELS) * N - 0.5);
      // Geen kleur waar het dichtstbijzijnde meetpunt geen waarde heeft.
      if (r.grid[Math.round(y) * N + Math.round(x)] == null) continue;
      let sum = 0, weight = 0;
      for (const row of [Math.floor(y), Math.ceil(y)]) {
        for (const col of [Math.floor(x), Math.ceil(x)]) {
          const v = r.grid[row * N + col];
          const w = (1 - Math.abs(y - row) || 1e-6) * (1 - Math.abs(x - col) || 1e-6);
          if (v != null) { sum += v * w; weight += w; }
        }
      }
      const t = Math.max(0, Math.min(1, scale(sum / weight, r.min, r.max)));
      img.data.set([...colors[Math.round(t * 255)], 255], (py * PIXELS + px) * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

export function draw(group: L.LayerGroup, r: Result) {
  L.imageOverlay(image(r), r.bounds, { opacity: 0.55 }).addTo(group);
  // Onzichtbare vakken voor de waarde bij aanwijzen.
  r.cells.forEach((c) => L.rectangle(c.bounds, { stroke: false, fillOpacity: 0 })
    .bindTooltip(`${c.value} ${r.unit}`, { sticky: true }).addTo(group));
}
