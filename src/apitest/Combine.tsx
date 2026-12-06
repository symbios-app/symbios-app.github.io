// Combinatiekaart: meerdere lagen over elkaar, plus berekeningen tussen twee databronnen.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { escapeHtml } from '../features/map/baseMap';
import { focusArea, focusBounds, inFocus, maskRaster } from './areas';
import { API as BRO, latestLevel, parseWells, searchArea } from './Bro';
import { COLORS, DEPTHS, PROPS, sld } from './SoilGrids';
import { NEAR_ZERO, OPS, SYMBOL, apply, sampleLattice, typicalRange, type Op } from './calc';
import * as Heat from './heat';
import { PALETTES, css, paletteFor, type Palette } from './palette';
import ScaleControls, { readSettings, writeSettings } from './ScaleControls';
import { autoRange, buildScale } from './scale';
import { HeatLegend, MapView, getJson, getText, type PanelProps } from './shared';
import { soilRaster, viewValues } from './soilSample';
import { YEAR } from './groundwater';
import { waterSurface } from './waterSurface';
import { OVERLAYS } from './overlays';
import { bgtLayer, BGT_MIN_ZOOM } from './bgtLayer';
import { TYPES as BGT_TYPES } from './bgtData';
import { cached, fetchJson, takeSlot } from './cache';
import { GROUPS, gbifUrl, parseMeasurements, parseOccurrences, parseWellFeatures, type Group, type Well } from './sources';
import stations from './data/luchtmeetnet-stations.json';

const WEATHER: Record<string, string> = {
  temperature_2m: 'Luchttemperatuur', soil_temperature_0cm: 'Bodemtemperatuur 0 cm', soil_temperature_6cm: 'Bodemtemperatuur 6 cm',
  soil_temperature_18cm: 'Bodemtemperatuur 18 cm', soil_moisture_0_to_1cm: 'Bodemvocht 0-1 cm', soil_moisture_3_to_9cm: 'Bodemvocht 3-9 cm',
  relative_humidity_2m: 'Luchtvochtigheid', precipitation: 'Neerslag (nu)', wind_speed_10m: 'Windsnelheid', cloud_cover: 'Bewolking',
  uv_index: 'UV-index', elevation: 'Maaiveldhoogte', pm2_5: 'Fijnstof PM2.5', pm10: 'Fijnstof PM10',
  nitrogen_dioxide: 'Stikstofdioxide (NO₂)', ammonia: 'Ammoniak (NH₃)',
};
const weatherMode = (variable: string) => ({
  name: 'Combineren', group: 'current' as const, vars: '',
  url: variable === 'elevation' ? 'https://api.open-meteo.com/v1/elevation'
    : /^pm|nitrogen|ammonia/.test(variable) ? 'https://air-quality-api.open-meteo.com/v1/air-quality'
      : 'https://api.open-meteo.com/v1/forecast',
});
const NATURA = 'https://api.pdok.nl/rvo/natura2000/ogc/v1/collections/natura2000/items';
const WIDTH = 384; // beeldpunten van het rekenraster

const AIR_API = 'https://api.luchtmeetnet.nl/open_api/measurements';
const WELLS_API = 'https://api.pdok.nl/bzk/bro-gminsamenhang-karakteristieken/ogc/v1/collections/gm_gmw/items';
const GBIF_KM = 2;
const AIR_FETCH = 8; // hooguit zoveel stations met actuele waarde (Luchtmeetnet: 10 per minuut)

// Een bron is "soil:<eigenschap>:<diepte>", "weer:<variabele>" of "getal:<waarde>".
// Bij "wms" is source het id van een kaartlaag uit overlays.ts.
type Layer = { id: number; visible: boolean; opacity: number } & (
  | { type: 'natura' } | { type: 'bro' } | { type: 'soil' | 'weer'; source: string } | { type: 'calc'; a: string; b: string; op: Op }
  | { type: 'wms'; source: string } | { type: 'bgt' } | { type: 'lucht' } | { type: 'gbif' } | { type: 'peilbuizen' }
);
const TYPES = {
  calc: 'Berekening', soil: 'Bodem (SoilGrids)', weer: 'Weer & lucht (Open-Meteo)', wms: 'Kaartlaag (AHN, bodemkaart, brandrisico)',
  bgt: 'Bostype (BGT)', natura: 'Natura 2000-grenzen', bro: 'Grondwater (BRO)', peilbuizen: 'Peilbuizen (BRO)',
  lucht: 'Luchtmeetnet (fijnstof)', gbif: 'Biodiversiteit (GBIF)',
};
/** Lagen met lijnen of punten; die komen bovenop de kleurlagen. */
const ON_TOP: Layer['type'][] = ['natura', 'bro', 'peilbuizen', 'lucht', 'gbif'];

function create(type: Layer['type'], id: number): Layer {
  const base = { id, visible: true, opacity: 0.8 };
  if (type === 'calc') return { ...base, type, a: 'soil:phh2o:0-5cm', op: '/', b: 'weer:soil_temperature_0cm' };
  if (type === 'soil') return { ...base, type, source: 'soil:phh2o:0-5cm' };
  if (type === 'weer') return { ...base, type, source: 'weer:soil_temperature_0cm' };
  if (type === 'wms') return { ...base, type, opacity: 0.6, source: OVERLAYS[0].id };
  return { ...base, type };
}

/** Kleur voor PM2.5 (µg/m³); 15 is de WHO-advieswaarde voor een daggemiddelde. */
const pmColor = (v: number | null) => (v == null ? '#999' : v < 15 ? '#1a9e77' : v < 25 ? '#c9a100' : v < 50 ? '#e8702a' : '#d6456a');

const STORE = 'combi-lagen';
function stored(): Layer[] {
  try {
    const layers = JSON.parse(localStorage.getItem(STORE) ?? 'null');
    if (Array.isArray(layers)) return layers;
  } catch { /* geblokkeerd of beschadigd */ }
  return [create('natura', 1), create('soil', 2)];
}

function describe(source: string) {
  const [kind, name, depth] = source.split(':');
  if (kind === 'getal') return { label: name, unit: '' };
  if (kind === 'soil') return { label: `${PROPS[name][0]} ${name === 'ocs' ? '0-30cm' : depth}`, unit: PROPS[name][2] };
  const unit = /temperature/.test(name) ? '°C' : /humidity|cloud/.test(name) ? '%' : /moisture/.test(name) ? 'm³/m³'
    : name === 'elevation' ? 'm' : name === 'precipitation' ? 'mm' : /wind/.test(name) ? 'km/h' : /uv/.test(name) ? '' : 'µg/m³';
  return { label: WEATHER[name], unit };
}
const soilMapName = (name: string, depth: string) => `${name}_${name === 'ocs' ? '0-30cm' : depth}_mean`;

type Raster = {
  values: Float32Array; a: Float32Array; b: Float32Array; width: number; height: number;
  bounds: L.LatLngBounds; min: number; max: number; nearZero: boolean;
};

/** Haalt een bron op als getallen op het rekenraster (kaartprojectie, rij 0 = noord). */
async function sourceRaster(map: L.Map, source: string, bounds: L.LatLngBounds, width: number, height: number) {
  const [kind, name, depth] = source.split(':');
  if (kind === 'getal') return new Float32Array(width * height).fill(+name);
  if (kind === 'soil') {
    const [, factor, , , high] = PROPS[name];
    return soilRaster(bounds, name, soilMapName(name, depth), factor, high * 2.5, width, height);
  }
  const grid = await Heat.load(map, weatherMode(name), name, '', 10);
  const sw = L.CRS.EPSG3857.project(bounds.getSouthWest());
  const ne = L.CRS.EPSG3857.project(bounds.getNorthEast());
  const lats = Array.from({ length: height }, (_, y) =>
    L.CRS.EPSG3857.unproject(L.point(sw.x, ne.y - ((y + 0.5) / height) * (ne.y - sw.y))).lat);
  const west = bounds.getWest();
  const span = bounds.getEast() - west;
  return Float32Array.from({ length: width * height }, (_, p) =>
    sampleLattice(grid, lats[Math.floor(p / width)], west + (((p % width) + 0.5) / width) * span));
}

async function calculate(map: L.Map, layer: Extract<Layer, { type: 'calc' }>): Promise<Raster> {
  const bounds = focusBounds() ?? map.getBounds();
  const sw = L.CRS.EPSG3857.project(bounds.getSouthWest());
  const ne = L.CRS.EPSG3857.project(bounds.getNorthEast());
  const width = WIDTH;
  const height = Math.max(1, Math.min(1024, Math.round((WIDTH * (ne.y - sw.y)) / (ne.x - sw.x))));
  const [a, b] = await Promise.all([layer.a, layer.b].map((s) => sourceRaster(map, s, bounds, width, height)));
  const area = focusArea();
  const mask = area && maskRaster(area, bounds, width, height);
  const values = a.map((v, i) => (mask && !mask[i] ? NaN : apply(layer.op, v, b[i])));
  const range = typicalRange(values);
  if (!range) throw new Error('Geen enkel punt heeft beide waarden (of er wordt overal door bijna nul gedeeld).');
  const nearZero = layer.op === '/' && b.some((v) => Math.abs(v) < NEAR_ZERO * 20);
  return { values, a, b, width, height, bounds, nearZero, ...range };
}

type Data =
  | { kind: 'calc'; raster: Raster }
  | { kind: 'weer'; grid: Heat.Result }
  | { kind: 'natura'; features: any[] }
  | { kind: 'bro'; wells: { lat: number; lon: number; id: string; value: number; date: string; t: number }[] }
  | { kind: 'soil'; range: { min: number; max: number } | null }
  | { kind: 'wms' } | { kind: 'bgt' }
  | { kind: 'lucht'; stations: { id: string; name: string; lat: number; lon: number; pm25: number | null; t: number | null }[] }
  | { kind: 'gbif'; points: { lat: number; lon: number; name: string; date: string; group: Group }[] }
  | { kind: 'peilbuizen'; wells: Well[] };
type State = { signature: string; data?: Data; error?: string };

/** Wat bepaalt of een laag opnieuw opgehaald moet worden (dekking en zichtbaarheid niet). */
const signature = (l: Layer, refresh: number, where: string) =>
  `${refresh}|${l.type}|${'source' in l ? l.source : ''}|${l.type === 'calc' ? `${l.a}${l.op}${l.b}` : ''}|${l.type === 'gbif' ? where : ''}`;

/** Stations in beeld; van de dichtstbijzijnde de laatste PM2.5 (zelfde cache als het Luchtmeetnet-tabblad). */
async function airStations(map: L.Map, centre: { lat: number; lon: number }) {
  const b = focusBounds() ?? map.getBounds();
  const seen = stations.items.filter((s) => b.contains([s.lat, s.lon]) && inFocus(s.lat, s.lon))
    .sort((x, y) => Math.hypot(x.lat - centre.lat, x.lon - centre.lon) - Math.hypot(y.lat - centre.lat, y.lon - centre.lon));
  const result: Extract<Data, { kind: 'lucht' }>['stations'] = [];
  for (const [i, s] of seen.entries()) {
    let pm25: number | null = null, t: number | null = null;
    if (i < AIR_FETCH) {
      try {
        const { data } = await cached(`rivm:${s.id}`, 15 * 60_000, async () => {
          takeSlot('rivm', 10);
          return parseMeasurements(await fetchJson(`${AIR_API}?station_number=${s.id}&page=1&order_by=timestamp_measured&order_direction=desc`));
        });
        const last = data.PM25.at(-1);
        if (last) [t, pm25] = last;
      } catch { /* limiet of storing: station zonder waarde tonen */ }
    }
    result.push({ id: s.id, name: s.name, lat: s.lat, lon: s.lon, pm25, t });
  }
  return result;
}

async function fetchLayer(map: L.Map, layer: Layer, centre: { lat: number; lon: number }): Promise<Data> {
  if (layer.type === 'wms') return { kind: 'wms' };
  if (layer.type === 'bgt') return { kind: 'bgt' };
  if (layer.type === 'lucht') return { kind: 'lucht', stations: await airStations(map, centre) };
  if (layer.type === 'gbif') {
    // Zelfde aanvraag en cache als het tabblad Biodiversiteit (straal rond het gekozen punt).
    const lat = centre.lat.toFixed(3), lon = centre.lon.toFixed(3);
    const points: Extract<Data, { kind: 'gbif' }>['points'] = [];
    for (const group of Object.keys(GROUPS) as Group[]) {
      const { data } = await cached(`gbif:${group}:${lat},${lon},${GBIF_KM}`, 24 * 3_600_000, async () => {
        takeSlot('gbif', 30);
        return parseOccurrences(await fetchJson(gbifUrl(group, +lat, +lon, GBIF_KM)));
      });
      data.points.forEach((p) => points.push({ lat: p.lat, lon: p.lon, name: p.name, date: p.date, group }));
    }
    return { kind: 'gbif', points };
  }
  if (layer.type === 'peilbuizen') {
    if (!focusArea() && map.getZoom() < 11) throw new Error('Zoom verder in (niveau 11 of hoger) of kies "alleen mijn gebied" en laad opnieuw.');
    const b = focusBounds() ?? map.getBounds();
    // Zelfde afronding en cache als het tabblad Peilbuizen.
    const bbox = [Math.floor(b.getWest() * 100), Math.floor(b.getSouth() * 100), Math.ceil(b.getEast() * 100), Math.ceil(b.getNorth() * 100)]
      .map((n) => (n / 100).toFixed(2)).join(',');
    const { data } = await cached(`gmw:${bbox}`, 24 * 3_600_000, async () => {
      takeSlot('pdok-gmw', 15);
      return parseWellFeatures(await fetchJson(`${WELLS_API}?f=json&limit=1000&bbox=${bbox}`));
    });
    return { kind: 'peilbuizen', wells: data.filter((w) => inFocus(w.lat, w.lon)) };
  }
  if (layer.type === 'calc') return { kind: 'calc', raster: await calculate(map, layer) };
  if (layer.type === 'soil') {
    // De kaart zelf komt als tegels; hier alleen het bereik in beeld, voor het contrast.
    const [, name, depth] = layer.source.split(':');
    const [, factor, , , high] = PROPS[name];
    const range = await viewValues(map, name, soilMapName(name, depth), high * 2.5, factor).catch(() => null);
    return { kind: 'soil', range };
  }
  if (layer.type === 'weer') {
    const name = layer.source.split(':')[1];
    return { kind: 'weer', grid: await Heat.load(map, weatherMode(name), name, '', 10) };
  }
  if (layer.type === 'natura') {
    const b = focusBounds() ?? map.getBounds();
    const json = await getJson(`${NATURA}?f=json&limit=100&bbox=${[b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((n) => n.toFixed(4)).join(',')}`);
    return { kind: 'natura', features: json.features };
  }
  const raw = await getText(`${BRO}/gmw/v1/characteristics/searches`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ area: searchArea(centre, 3) }),
  });
  const queue = parseWells(raw).filter((w) => inFocus(w.lat, w.lon)).sort((x, y) => Math.hypot(x.lat - centre.lat, x.lon - centre.lon) - Math.hypot(y.lat - centre.lat, y.lon - centre.lon)).slice(0, 25);
  const wells: Extract<Data, { kind: 'bro' }>['wells'] = [];
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let w = queue.shift(); w; w = queue.shift()) {
      const level = await latestLevel(w).catch(() => null);
      if (level) wells.push({ lat: w.lat, lon: w.lon, id: w.id, value: level.v, date: level.note, t: level.t });
    }
  }));
  return { kind: 'bro', wells };
}

/** Schaal, instellingssleutel en legendatekst voor een laag met kleuren. */
function scaling(layer: Layer, data?: Data) {
  let key: string, palette: Palette, min: number, max: number, label: string, unit: string, measured = true;
  if (layer.type === 'soil') {
    const name = layer.source.split(':')[1];
    const seen = data?.kind === 'soil' && readSettings(`bodem:${name}`).mode === 'spread' ? data.range : null;
    [key, palette, min, max, measured] = [`bodem:${name}`, COLORS[name], seen?.min ?? PROPS[name][3], seen?.max ?? PROPS[name][4], !!seen];
    ({ label, unit } = describe(layer.source));
  } else if (layer.type === 'weer' && data?.kind === 'weer') {
    const name = layer.source.split(':')[1];
    [key, palette, min, max] = [`combi:weer:${name}`, paletteFor(name), data.grid.min, data.grid.max];
    ({ label, unit } = describe(layer.source));
  } else if (layer.type === 'calc' && data?.kind === 'calc') {
    const a = describe(layer.a), b = describe(layer.b);
    [key, palette, min, max] = [`combi:calc:${layer.a}${layer.op}${layer.b}`, PALETTES.neutral, data.raster.min, data.raster.max];
    label = `${a.label} ${SYMBOL[layer.op]} ${b.label}`;
    unit = layer.op === '/' ? [a.unit || '1', b.unit].filter(Boolean).join(' / ')
      : layer.op === '*' ? [a.unit, b.unit].filter(Boolean).join(' · ') : a.unit === b.unit ? a.unit : '';
  } else if (layer.type === 'bro' && data?.kind === 'bro' && data.wells.length) {
    const values = data.wells.map((w) => w.value);
    [key, palette, min, max] = ['combi:grondwater', PALETTES.depth, Math.min(...values), Math.max(...values)];
    label = 'Grondwater onder maaiveld';
    unit = 'm';
  } else return null;
  // Grondwater: standaard vaste, natuurlijke kleuren.
  const settings = readSettings(key, layer.type === 'bro' ? { mode: 'fixed', lo: 0, hi: 4 } : undefined);
  return { key, palette, settings, label, unit, measured, sc: buildScale(settings, palette, min, max) };
}

function image(r: Raster, color: (v: number) => number[]) {
  const canvas = document.createElement('canvas');
  canvas.width = r.width;
  canvas.height = r.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(r.width, r.height);
  r.values.forEach((v, i) => { if (Number.isFinite(v)) img.data.set(color(v), i * 4); });
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

function SourceSelect({ value, onChange, constant }: { value: string; onChange: (v: string) => void; constant?: boolean }) {
  const [kind, name, depth] = value.split(':');
  return (
    <>
      <select value={kind === 'getal' ? 'getal' : `${kind}:${name}`} onChange={(e) => {
        const next = e.target.value;
        onChange(next === 'getal' ? 'getal:1' : next.startsWith('soil') ? `${next}:${depth ?? '0-5cm'}` : next);
      }}>
        <optgroup label="Bodem (SoilGrids)">
          {Object.entries(PROPS).map(([k, v]) => <option key={k} value={`soil:${k}`}>{v[0]}</option>)}
        </optgroup>
        <optgroup label="Weer & lucht (Open-Meteo)">
          {Object.entries(WEATHER).map(([k, v]) => <option key={k} value={`weer:${k}`}>{v}</option>)}
        </optgroup>
        {constant && <option value="getal">Vast getal</option>}
      </select>
      {kind === 'soil' && name !== 'ocs' && (
        <select value={depth} onChange={(e) => onChange(`soil:${name}:${e.target.value}`)}>
          {DEPTHS.map((d) => <option key={d}>{d}</option>)}
        </select>
      )}
      {kind === 'getal' && <input type="number" step="any" value={name} onChange={(e) => onChange(`getal:${e.target.value}`)} />}
    </>
  );
}

export default function Combine({ loc, setLoc }: PanelProps) {
  const [layers, setLayers] = useState<Layer[]>(stored);
  const [type, setType] = useState<Layer['type']>('calc');
  const [refresh, setRefresh] = useState(0);
  const [, redraw] = useState(0);
  const [states, setStates] = useState<Record<number, State>>({});
  const [hover, setHover] = useState('');
  const [bgtStatus, setBgtStatus] = useState('');
  const map = useRef<L.Map | null>(null);
  const forest = useRef<L.LayerGroup | null>(null);
  const latest = useRef({ layers, states });
  latest.current = { layers, states };
  const where = `${loc.lat},${loc.lon}`;

  // De BGT-boskaart laadt zichzelf bij schuiven en zoomen; één exemplaar, aan zolang er een zichtbare BGT-laag is.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const wanted = layers.some((l) => l.type === 'bgt' && l.visible);
    if (wanted && !forest.current) forest.current = bgtLayer(m, setBgtStatus).addTo(m);
    if (!wanted && forest.current) { forest.current.remove(); forest.current = null; }
  }, [layers]);

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify(layers)); } catch { /* alleen deze sessie */ }
  }, [layers]);

  const wanted = layers.map((l) => `${l.id}:${signature(l, refresh, where)}`).join(';');
  useEffect(() => {
    // Korte vertraging zodat snel doorklikken geen aanvragen kost.
    const timer = setTimeout(() => {
      for (const layer of latest.current.layers) {
        const sig = signature(layer, refresh, where);
        if (latest.current.states[layer.id]?.signature === sig) continue;
        setStates((s) => ({ ...s, [layer.id]: { signature: sig } }));
        const done = (result: Partial<State>) => setStates((s) =>
          (s[layer.id]?.signature === sig ? { ...s, [layer.id]: { signature: sig, ...result } } : s));
        fetchLayer(map.current!, layer, loc).then((data) => done({ data }), (e: Error) => done({ error: e.message }));
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [wanted]);

  // Waarden onder de muis voor berekende lagen.
  useEffect(() => {
    const m = map.current!;
    const move = (e: L.LeafletMouseEvent) => {
      const lines = latest.current.layers.flatMap((layer) => {
        const data = latest.current.states[layer.id]?.data;
        if (!layer.visible || layer.type !== 'calc' || data?.kind !== 'calc') return [];
        const r = data.raster;
        const p = L.CRS.EPSG3857.project(e.latlng);
        const sw = L.CRS.EPSG3857.project(r.bounds.getSouthWest());
        const ne = L.CRS.EPSG3857.project(r.bounds.getNorthEast());
        const x = Math.floor(((p.x - sw.x) / (ne.x - sw.x)) * r.width);
        const y = Math.floor(((ne.y - p.y) / (ne.y - sw.y)) * r.height);
        if (x < 0 || y < 0 || x >= r.width || y >= r.height) return [];
        const i = y * r.width + x;
        const show = (v: number) => (Number.isFinite(v) ? +v.toFixed(3) : '–');
        return [`${describe(layer.a).label} ${show(r.a[i])} ${SYMBOL[layer.op]} ${describe(layer.b).label} ${show(r.b[i])} = ${show(r.values[i])}`];
      });
      setHover(lines.join(' · '));
    };
    m.on('mousemove', move);
    return () => { m.off('mousemove', move); };
  }, []);

  const update = (id: number, change: object) => setLayers(layers.map((l) => (l.id === id ? { ...l, ...change } as Layer : l)));
  /** Kleurlagen komen onder de grenzen en putten die al bovenaan liggen. */
  const add = (kind: Layer['type']) => {
    const next = [...layers];
    let at = 0;
    if (!ON_TOP.includes(kind)) while (at < next.length && ON_TOP.includes(next[at].type)) at++;
    next.splice(at, 0, create(kind, Date.now()));
    setLayers(next);
  };
  const move = (i: number, by: number) => {
    const next = [...layers];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setLayers(next);
  };

  function draw(group: L.LayerGroup) {
    layers.forEach((layer, i) => {
      if (!layer.visible) return;
      const data = states[layer.id]?.data;
      if (!data) return;
      // Bovenaan in de lijst = bovenop de kaart.
      const pane = `combi-${i}`;
      const element = map.current!.getPane(pane) ?? map.current!.createPane(pane);
      element.style.zIndex = String(399 - i);
      const s = scaling(layer, data);
      const opacity = s?.settings.opacity ?? layer.opacity;
      if (layer.type === 'soil' && s) {
        const [, name, depth] = layer.source.split(':');
        const mapName = soilMapName(name, depth);
        L.tileLayer.wms(`https://maps.isric.org/mapserv?map=/map/${name}.map`, {
          layers: mapName, format: 'image/png', transparent: true, version: '1.1.1', opacity, pane,
          SLD_BODY: sld(mapName, s.sc, PROPS[name][1]),
        } as L.WMSOptions).addTo(group);
      } else if (data.kind === 'weer' && s) {
        Heat.overlay(data.grid, s.sc, s.settings.smooth ?? 1, { opacity, pane }).addTo(group);
      } else if (data.kind === 'calc' && s) {
        L.imageOverlay(image(data.raster, s.sc.color), data.raster.bounds, { opacity, pane }).addTo(group);
      } else if (layer.type === 'wms') {
        const o = OVERLAYS.find((x) => x.id === layer.source);
        if (o) L.tileLayer.wms(o.url, {
          format: 'image/png', transparent: true, version: '1.3.0', attribution: o.source, ...o.options, opacity: layer.opacity, pane,
        } as L.WMSOptions).addTo(group);
      } else if (data.kind === 'lucht') {
        data.stations.forEach((st) => L.circleMarker([st.lat, st.lon], {
          pane, radius: 7, color: '#222', weight: 1, fillColor: pmColor(st.pm25), fillOpacity: 0.95,
        }).bindTooltip(escapeHtml(`${st.name}: ${st.pm25 == null ? 'geen actuele PM2.5 opgehaald'
          : `PM2.5 ${st.pm25} µg/m³ (${new Date(st.t!).toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' })})`}`)).addTo(group));
      } else if (data.kind === 'gbif') {
        const renderer = L.canvas({ pane, padding: 0.5 });
        data.points.forEach((p) => L.circleMarker([p.lat, p.lon], {
          renderer, radius: 4, color: '#fff', weight: 1, fillColor: GROUPS[p.group].color, fillOpacity: 0.9,
        }).bindTooltip(escapeHtml(`${GROUPS[p.group].label}: ${p.name} · ${p.date || 'datum onbekend'}`)).addTo(group));
      } else if (data.kind === 'peilbuizen') {
        data.wells.forEach((w) => L.circleMarker([w.lat, w.lon], {
          pane, radius: 4, color: '#fff', weight: 1, fillColor: '#2a78d6', fillOpacity: 1,
        }).bindTooltip(escapeHtml(`Peilbuis ${w.id}${w.ground != null ? `, maaiveld ${w.ground} m NAP` : ''}`)).addTo(group));
      } else if (data.kind === 'natura') {
        data.features.forEach((f) => L.geoJSON(f, {
          pane, style: { color: '#0b3d0b', weight: 2.5, opacity: layer.opacity, fillOpacity: layer.opacity * 0.1 },
        } as L.GeoJSONOptions).bindTooltip(escapeHtml(String(f.properties.naam_n2k)), { sticky: true }).addTo(group));
      } else if (data.kind === 'bro' && s) {
        const recent = data.wells.filter((w) => Date.now() - w.t < 2 * YEAR).map((w) => ({ ...w, v: w.value }));
        waterSurface(recent, 750, s.sc.color, opacity, pane)?.addTo(group);
        data.wells.forEach((w) => L.circleMarker([w.lat, w.lon], {
          pane, radius: 3, color: '#222', weight: 1, fillColor: css(s.sc.color(w.value)), fillOpacity: 1,
        }).bindTooltip(escapeHtml(`${w.id}: ${w.value} m onder maaiveld (${w.date})`)).addTo(group));
      }
    });
  }

  return (
    <section>
      <div className="row">
        <select aria-label="Soort laag" value={type} onChange={(e) => setType(e.target.value as Layer['type'])}>
          {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="go" onClick={() => add(type)}>Laag toevoegen</button>
        <button onClick={() => setRefresh(refresh + 1)}>Lagen opnieuw laden voor dit gebied</button>
        <span className="muted">Bovenste in de lijst ligt bovenop.</span>
      </div>

      {layers.map((layer, i) => {
        const state = states[layer.id];
        const s = scaling(layer, state?.data);
        const save = (next: Parameters<typeof writeSettings>[1]) => { writeSettings(s!.key, next); redraw((n) => n + 1); };
        return (
          <div className="box layer" key={layer.id}>
            <div className="row">
              <label><input type="checkbox" checked={layer.visible} onChange={() => update(layer.id, { visible: !layer.visible })} />
                <b>{TYPES[layer.type]}</b></label>
              {(layer.type === 'soil' || layer.type === 'weer') && (
                <SourceSelect value={layer.source} onChange={(source) => update(layer.id, { source, type: source.startsWith('soil') ? 'soil' : 'weer' })} />
              )}
              {layer.type === 'calc' && (
                <>
                  <SourceSelect constant value={layer.a} onChange={(a) => update(layer.id, { a })} />
                  <select aria-label="Bewerking" value={layer.op} onChange={(e) => update(layer.id, { op: e.target.value })}>
                    {Object.entries(OPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <SourceSelect constant value={layer.b} onChange={(b) => update(layer.id, { b })} />
                </>
              )}
              {layer.type === 'wms' && (
                <select aria-label="Kaartlaag" value={layer.source} onChange={(e) => update(layer.id, { source: e.target.value })}>
                  {OVERLAYS.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              )}
              {(layer.type === 'natura' || layer.type === 'wms') && (
                <label>Dekking <input type="range" min="0.1" max="1" step="0.05" value={layer.opacity}
                  onChange={(e) => update(layer.id, { opacity: +e.target.value })} /></label>
              )}
              <button aria-label="Omhoog" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button aria-label="Omlaag" disabled={i === layers.length - 1} onClick={() => move(i, 1)}>↓</button>
              <button aria-label="Verwijderen" onClick={() => setLayers(layers.filter((l) => l.id !== layer.id))}>✕</button>
            </div>
            {!state?.data && !state?.error && <p>Laden…</p>}
            {state?.error && <p className="error">{state.error}</p>}
            {state?.data?.kind === 'calc' && state.data.raster.nearZero && (
              <p className="muted">Let op: de deler komt dicht bij nul. Rond nul worden de uitkomsten extreem; daaronder (|waarde| &lt; {NEAR_ZERO}) blijft de kaart leeg. Het verschil (−) is dan vaak bruikbaarder.</p>
            )}
            {state?.data?.kind === 'bro' && !state.data.wells.length && <p>Geen putten met een grondwaterstand binnen 3 km.</p>}
            {layer.type === 'wms' && (() => {
              const o = OVERLAYS.find((x) => x.id === layer.source);
              return o && (
                <details>
                  <summary className="muted">{o.source} · {o.date}</summary>
                  <div className="tall"><img src={o.legend} alt={`Legenda ${o.name}`} /></div>
                </details>
              );
            })()}
            {layer.type === 'bgt' && (
              <>
                <div className="legend">
                  {Object.values(BGT_TYPES).slice(0, 4).map(([label, colour]) => <span key={label}><i style={{ background: colour }} />{label}</span>)}
                </div>
                <p className="muted">
                  {bgtStatus || `Zoom in tot niveau ${BGT_MIN_ZOOM} of hoger.`} Ligt altijd onder de punt- en lijnlagen; laadt bij schuiven
                  en zoomen vanzelf bij.
                </p>
              </>
            )}
            {state?.data?.kind === 'lucht' && (
              <p className="muted">
                {state.data.stations.length} station(s) in beeld; kleur = laatste PM2.5 van de {Math.min(AIR_FETCH, state.data.stations.length)} dichtstbijzijnde
                (groen &lt; 15, geel &lt; 25, oranje &lt; 50, rood ≥ 50 µg/m³; grijs = niet opgehaald). Verschoven? Klik "Lagen opnieuw laden".
              </p>
            )}
            {state?.data?.kind === 'gbif' && (
              <div className="legend">
                {(Object.keys(GROUPS) as Group[]).map((g) => <span key={g}><i style={{ background: GROUPS[g].color }} />{GROUPS[g].label}</span>)}
                <span className="muted">{state.data.points.length} waarnemingen binnen {GBIF_KM} km van het gekozen punt, afgelopen 10 jaar.</span>
              </div>
            )}
            {state?.data?.kind === 'peilbuizen' && <p className="muted">{state.data.wells.length} peilbuizen in beeld. Waterstanden: zie de laag Grondwater (BRO).</p>}
            {s && (
              <>
                <HeatLegend label={s.label} unit={s.unit} sc={s.sc} measured={s.measured} />
                <details>
                  <summary>Kleuren en schaal</summary>
                  <ScaleControls smooth={layer.type === 'weer'} settings={s.settings} save={save} opacity={layer.opacity} onAuto={() => save({
                    ...s.settings, mode: 'spread',
                    ...autoRange((s.settings.palette && PALETTES[s.settings.palette]) || s.palette, s.sc.min, s.sc.max, s.settings.minSpan),
                  })} />
                </details>
              </>
            )}
          </div>
        );
      })}

      <MapView loc={loc} setLoc={setLoc} mapRef={map} deps={[layers, states, JSON.stringify(layers.map((l) => scaling(l, states[l.id]?.data)?.settings))]} layers={draw} />
      <p className="readout">{hover || 'Beweeg over een berekende laag om de waarden te zien.'}</p>
      <p className="muted">
        Berekende lagen gebruiken de actuele weerwaarden en gelden voor het beeld op het moment van laden. Weerdata heeft een
        resolutie van enkele kilometers, bodemdata 250 m: een uitkomst is nooit fijner of zekerder dan de grofste bron.
        Bronnen: ISRIC SoilGrids (CC BY 4.0), Open-Meteo.com (CC BY 4.0), PDOK Natura 2000, BRO, BGT (PDOK), AHN (PDOK),
        BRO Bodemkaart, EFFIS/GWIS (Copernicus), Luchtmeetnet.nl, GBIF.org.
      </p>
    </section>
  );
}
