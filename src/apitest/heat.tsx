// Kleurvlakken voor Open-Meteo: een raster van punten over het zichtbare kaartbeeld, in één request.
import L from 'leaflet';
import { getJson, heatColor, scale } from './shared';
import type { Mode } from './OpenMeteo';

const N = 8; // 8 × 8 = 64 locaties; Open-Meteo telt elke locatie als een call.

export type Result = {
  key: string; label: string; unit: string; min: number; max: number;
  cells: { bounds: [[number, number], [number, number]]; value: number }[];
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

  const json = await getJson(`${mode.url}?${p.toString().replace(/%2C/g, ',')}`);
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
  };
}

export function draw(group: L.LayerGroup, r: Result) {
  r.cells.forEach((c) => L.rectangle(c.bounds, {
    stroke: false, fillColor: heatColor(scale(c.value, r.min, r.max)), fillOpacity: 0.55,
  }).bindTooltip(`${c.value} ${r.unit}`, { sticky: true }).addTo(group));
}
