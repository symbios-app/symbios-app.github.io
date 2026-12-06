import { Component, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import L from 'leaflet';
import { escapeHtml } from '../features/map/baseMap';
import { heightAt } from './ahn';
import { TYPES } from './bgtData';
import { BGT_NAME, bgtInfo, bgtLayer } from './bgtLayer';
import { activeArea, focusArea, getState, update, useAreas } from './areas';
import { keep } from './idb';
import { OVERLAYS, activeOverlays, makeLayer, saveOverlays } from './overlays';
import { css, type Scale } from './palette';
import type { Well } from './sources';

/** `view` wordt alleen door de zoekbalk gezet: de kaart springt dan naar die begrenzing. */
export type Loc = { lat: number; lon: number; view?: [[number, number], [number, number]] };
export type PanelProps = { loc: Loc; setLoc: (l: Loc) => void; openWell?: (w: Well) => void };

// Cache per URL zolang de pagina open is, zodat herhaald klikken geen quota kost.
const cache = new Map<string, Promise<string>>();

const HOUR = 3_600_000;
/** Hoe lang een antwoord geldig blijft, naar hoe snel de bron verandert. */
function lifetime(url: string) {
  if (/archive-api|climate-api/.test(url)) return 24 * HOUR;
  if (/open-meteo|luchtmeetnet/.test(url)) return HOUR / 4;
  if (/broservices|gbif/.test(url)) return 24 * HOUR;
  return 7 * 24 * HOUR; // bodem, grenzen, kaarten
}

export function getText(url: string, init?: RequestInit): Promise<string> {
  const key = url + (init?.body ?? '');
  let hit = cache.get(key);
  if (!hit) {
    const load = () => fetch(url, init).then(async (r) => {
      const text = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${text.slice(0, 300) || r.statusText}`);
      return text;
    });
    // Volg je een gebied, dan kijk je er vaak: bewaar antwoorden ook na het sluiten van de pagina.
    hit = activeArea() ? keep(`url:${key}`, lifetime(url), load) : load();
    cache.set(key, hit);
    hit.catch(() => cache.delete(key));
  }
  return hit;
}
export const getJson = async (url: string) => JSON.parse(await getText(url));

/** Laadstatus + foutmelding rond een knopactie. */
export function useLoad<T>() {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);
  async function run(fn: () => Promise<T>) {
    const id = ++latest.current;
    setBusy(true);
    setError('');
    setData(null);
    try {
      const result = await fn();
      if (id === latest.current) setData(result);
    } catch (e) {
      if (id === latest.current) setError((e as Error).message);
    } finally {
      if (id === latest.current) setBusy(false);
    }
  }
  return { data, error, busy, run };
}

export function Status({ busy, error }: { busy: boolean; error: string }) {
  if (busy) return <p>Laden…</p>;
  return error ? <p className="error">{error}</p> : null;
}

export function Raw({ url, data }: { url?: string; data: unknown }) {
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  return (
    <details>
      <summary>Ruwe respons</summary>
      {url && <p><a href={url} target="_blank" rel="noreferrer">{url}</a></p>}
      <pre>{text.length > 20000 ? text.slice(0, 20000) + '\n… (ingekort)' : text}</pre>
    </details>
  );
}

export function Table({ head, rows }: { head: string[]; rows: unknown[][] }) {
  return (
    <div className="scroll">
      <table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j}>{c == null || c === '' ? '–' : String(c)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Voorkomt een wit scherm: een fout in één tabblad blijft binnen dat tabblad. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(e: Error) { return { error: e.message }; }
  render() {
    return this.state.error ? <p className="error">Er ging iets mis in dit tabblad: {this.state.error}</p> : this.props.children;
  }
}

export function HeatLegend({ label, unit, sc, measured = true, low, high }: {
  label: string; unit: string; sc: Scale; measured?: boolean; low?: string; high?: string;
}) {
  const num = (v: number) => +v.toFixed(2);
  const gradient = `linear-gradient(90deg, ${Array.from({ length: 21 }, (_, i) => css(sc.color(sc.lo + ((sc.hi - sc.lo) * i) / 20))).join(',')})`;
  return (
    <div className="heatlegend">
      <b>{label}</b>
      <span>{num(sc.lo)} {unit} {low}</span>
      <i style={{ backgroundImage: `${gradient}, repeating-conic-gradient(#bbb 0 25%, #fff 0 50%)` }} />
      <span>{num(sc.hi)} {unit} {high}</span>
      {measured && <span className="muted">gemeten: {num(sc.min)} tot {num(sc.max)} {unit}</span>}
    </div>
  );
}

/** Leaflet-kaart met wegenkaart en satellietbeeld. `layers` tekent extra lagen en wordt herbouwd als `deps` wijzigt. */
export function MapView({ loc, setLoc, layers, deps = [], fit = false, mapRef, forest = false }: PanelProps & {
  /** Het tabblad tekent de boskaart zelf; dan niet ook als aan/uit-laag aanbieden. */
  forest?: boolean;
  layers?: (group: L.LayerGroup) => void; deps?: unknown[]; fit?: boolean; mapRef?: MutableRefObject<L.Map | null>;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.CircleMarker | null>(null);
  const group = useRef<L.FeatureGroup | null>(null);
  const click = useRef(setLoc);
  click.current = setLoc;
  const [overlays, setOverlays] = useState<string[]>(activeOverlays);
  const [bgtStatus, setBgtStatus] = useState('');
  const areas = useAreas();
  const areaGroup = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const m = L.map(el.current!).setView([loc.lat, loc.lon], 11);
    const focus = focusArea();
    if (focus) m.fitBounds(focus.bbox, { animate: false, maxZoom: 16 });
    // Masker boven de datalagen (verbergt alles buiten je gebied), omtrek daarboven.
    for (const [name, z] of [['masker', 450], ['gebied', 460]] as const) {
      const pane = m.createPane(name);
      pane.style.zIndex = String(z);
      pane.style.pointerEvents = 'none';
    }
    const road = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap-bijdragers', maxZoom: 19,
    }).addTo(m);
    const satellite = L.tileLayer('https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg', {
      attribution: 'Luchtfoto: PDOK (alleen Nederland)', maxZoom: 19,
    });
    m.createPane('wms-onder').style.zIndex = '250'; // boven de achtergrond, onder de datalagen
    const extra = Object.fromEntries(OVERLAYS.map((o) => [o.name, makeLayer(o)]));
    const active = new Set(activeOverlays());
    OVERLAYS.forEach((o) => active.has(o.id) && extra[o.name].addTo(m));
    m.createPane('bgt').style.zIndex = '350'; // vlakken boven de rasterlagen, onder de datalagen
    if (!forest) {
      extra[BGT_NAME] = bgtLayer(m, setBgtStatus) as unknown as L.TileLayer.WMS;
      if (active.has('bgt')) extra[BGT_NAME].addTo(m);
    }
    L.control.layers({ Kaart: road, Satelliet: satellite }, extra, { collapsed: false }).addTo(m);
    const toggle = (on: boolean) => (e: L.LayersControlEvent) => {
      const id = e.name === BGT_NAME ? 'bgt' : OVERLAYS.find((o) => o.name === e.name)!.id;
      if (on) active.add(id); else active.delete(id);
      saveOverlays([...active]);
      if (!on && id === 'ahn') m.closePopup();
      setOverlays([...active]);
    };
    m.on('overlayadd', toggle(true));
    m.on('overlayremove', toggle(false));
    m.on('click', (e) => {
      if (!active.has('ahn') || getState().drawing) return;
      const popup = L.popup().setLatLng(e.latlng).setContent('Hoogte laden…').openOn(m);
      heightAt(e.latlng.lat, e.latlng.lng).then(
        (h) => popup.setContent(h == null ? 'AHN: geen hoogte op dit punt' : `AHN-maaiveld: <b>${escapeHtml(String(h))} m NAP</b>`),
        () => popup.setContent('Hoogte ophalen mislukt'));
    });
    group.current = L.featureGroup().addTo(m);
    marker.current = L.circleMarker([loc.lat, loc.lon], { radius: 6, color: '#fff', weight: 3, fillColor: '#000', fillOpacity: 1, interactive: false }).addTo(m);
    m.on('click', (e) => {
      const point = { lat: +e.latlng.lat.toFixed(4), lon: +e.latlng.lng.toFixed(4) };
      const { drawing } = getState();
      if (drawing) update({ drawing: [...drawing, [point.lat, point.lon]] });
      else click.current(point);
    });
    areaGroup.current = L.layerGroup().addTo(m);
    map.current = m;
    if (mapRef) mapRef.current = m;
    return () => { m.remove(); };
  }, []);

  useEffect(() => {
    marker.current!.setLatLng([loc.lat, loc.lon]).bringToFront();
    if (!map.current!.getBounds().contains([loc.lat, loc.lon])) map.current!.panTo([loc.lat, loc.lon]);
  }, [loc.lat, loc.lon]);

  useEffect(() => {
    if (loc.view) map.current!.fitBounds(loc.view, { animate: false, maxZoom: 16 });
  }, [loc.view]);

  useEffect(() => {
    const g = areaGroup.current!;
    g.clearLayers();
    const area = activeArea(areas);
    if (area) {
      const rings = area.polygons.flatMap((p) => p.map((r) => r.map(([lon, lat]): [number, number] => [lat, lon])));
      if (areas.only) {
        const world: [number, number][] = [[85, -180], [85, 180], [-85, 180], [-85, -180]];
        L.polygon([world, ...rings], { pane: 'masker', stroke: false, fillColor: '#fff', fillOpacity: 0.93, interactive: false }).addTo(g);
      }
      L.polyline(rings, { pane: 'gebied', color: '#c2185b', weight: 2.5, interactive: false }).addTo(g);
    }
    if (areas.drawing) {
      L.polyline(areas.drawing, { pane: 'gebied', color: '#c2185b', dashArray: '6 4', interactive: false }).addTo(g);
      areas.drawing.forEach((p) => L.circleMarker(p, { pane: 'gebied', radius: 4, color: '#c2185b', fillOpacity: 1, interactive: false }).addTo(g));
    }
    el.current!.style.cursor = areas.drawing ? 'crosshair' : '';
  }, [areas]);

  useEffect(() => {
    group.current!.clearLayers();
    layers?.(group.current!);
    marker.current!.bringToFront();
    if (!fit || focusArea()) return;
    // Niet group.getBounds(): tegellagen (WMS) hebben geen grenzen en laten die functie crashen.
    const bounds = L.latLngBounds([]);
    group.current!.eachLayer((l: any) => { if (l.getBounds) bounds.extend(l.getBounds()); });
    if (bounds.isValid()) map.current!.fitBounds(bounds);
  }, deps);

  return (
    <>
      <div ref={el} className="map" />
      {!forest && overlays.includes('bgt') && (
        <div className="overlayinfo">
          <b>{BGT_NAME}</b> <span className="muted">{bgtInfo.explanation} Bron: {bgtInfo.source}.</span>
          <div className="legend">
            {Object.values(TYPES).slice(0, 4).map(([label, colour]) => <span key={label}><i style={{ background: colour }} />{label}</span>)}
          </div>
          <div>{bgtStatus}</div>
        </div>
      )}
      {OVERLAYS.filter((o) => overlays.includes(o.id)).map((o) => (
        <details className="overlayinfo" key={o.id} open>
          <summary><b>{o.name}</b> <span className="muted">{o.source} · {o.date}</span></summary>
          <div className="tall"><img src={o.legend} alt={`Legenda ${o.name}`} /></div>
        </details>
      ))}
    </>
  );
}

export type Series = { name: string; points: [number, number | null][] };
const COLORS = ['#2a78d6', '#e8702a', '#1a9e77', '#a24fbf', '#c9a100', '#d6456a', '#555'];

/** Eenvoudige SVG-lijngrafiek; x is een tijdstip in ms. Beweeg de muis voor waarden. */
export function Chart({ title, unit, series }: { title: string; unit?: string; series: Series[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 900, H = 220, left = 55, bottom = 20, top = 8;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const s of series) for (const [x, y] of s.points) {
    if (y == null) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x0 === Infinity) return <p><b>{title}</b>: geen waarden voor deze locatie/periode.</p>;
  if (y0 === y1) { y0 -= 1; y1 += 1; }
  const px = (x: number) => left + ((x - x0) / (x1 - x0 || 1)) * (W - left - 5);
  const py = (y: number) => top + (1 - (y - y0) / (y1 - y0)) * (H - top - bottom);
  const date = (x: number) => new Date(x).toLocaleDateString('nl-NL', { timeZone: 'UTC' });
  const path = (s: Series) => {
    let d = '', pen = false;
    for (const [x, y] of s.points) {
      if (y == null) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${px(x).toFixed(1)} ${py(y).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  const nearest = (s: Series) => hover == null ? null : s.points.reduce<[number, number | null] | null>(
    (best, p) => !best || Math.abs(p[0] - hover) < Math.abs(best[0] - hover) ? p : best, null);
  const shown = hover == null ? null : nearest(series[0]);
  return (
    <figure>
      <figcaption>
        <b>{title}</b> {unit && <span className="muted">({unit})</span>}
        {shown && <span> · {new Date(shown[0]).toISOString().slice(0, 16).replace('T', ' ')}</span>}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} onMouseLeave={() => setHover(null)} onMouseMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const sx = ((e.clientX - box.left) / box.width) * W;
        setHover(x0 + Math.max(0, Math.min(1, (sx - left) / (W - left - 5))) * (x1 - x0));
      }}>
        {[0, 0.5, 1].map((f) => {
          const v = y0 + f * (y1 - y0);
          return (
            <g key={f}>
              <line x1={left} x2={W} y1={py(v)} y2={py(v)} stroke="#ddd" />
              <text x={left - 4} y={py(v) + 4} textAnchor="end">{+v.toFixed(2)}</text>
            </g>
          );
        })}
        <text x={left} y={H - 5}>{date(x0)}</text>
        <text x={W} y={H - 5} textAnchor="end">{date(x1)}</text>
        {series.map((s, i) => <path key={s.name} d={path(s)} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth="1.5" />)}
        {shown && <line x1={px(shown[0])} x2={px(shown[0])} y1={top} y2={H - bottom} stroke="#888" />}
      </svg>
      <div className="legend">
        {series.map((s, i) => (
          <span key={s.name}>
            <i style={{ background: COLORS[i % COLORS.length] }} />{s.name}
            {hover != null && <b> {nearest(s)?.[1] ?? '–'}</b>}
          </span>
        ))}
      </div>
    </figure>
  );
}
