import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';

export type Loc = { lat: number; lon: number };
export type PanelProps = { loc: Loc; setLoc: (l: Loc) => void };

// Cache per URL zolang de pagina open is, zodat herhaald klikken geen quota kost.
const cache = new Map<string, Promise<string>>();

export function getText(url: string, init?: RequestInit): Promise<string> {
  const key = url + (init?.body ?? '');
  let hit = cache.get(key);
  if (!hit) {
    hit = fetch(url, init).then(async (r) => {
      const text = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${text.slice(0, 300) || r.statusText}`);
      return text;
    });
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

/** Leaflet-kaart met PDOK-achtergrond. `layers` tekent extra lagen en wordt herbouwd als `deps` wijzigt. */
export function MapView({ loc, setLoc, layers, deps = [], fit = false }: PanelProps & {
  layers?: (group: L.LayerGroup) => void; deps?: unknown[]; fit?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.CircleMarker | null>(null);
  const group = useRef<L.FeatureGroup | null>(null);
  const click = useRef(setLoc);
  click.current = setLoc;

  useEffect(() => {
    const m = L.map(el.current!).setView([loc.lat, loc.lon], 11);
    L.tileLayer('https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/standaard/EPSG:3857/{z}/{x}/{y}.png', {
      attribution: 'Kaart: PDOK / Kadaster', maxZoom: 19,
    }).addTo(m);
    group.current = L.featureGroup().addTo(m);
    marker.current = L.circleMarker([loc.lat, loc.lon], { radius: 8, color: '#c00', fillOpacity: 0.8 }).addTo(m);
    m.on('click', (e) => click.current({ lat: +e.latlng.lat.toFixed(4), lon: +e.latlng.lng.toFixed(4) }));
    map.current = m;
    return () => { m.remove(); };
  }, []);

  useEffect(() => {
    marker.current!.setLatLng([loc.lat, loc.lon]).bringToFront();
    if (!map.current!.getBounds().contains([loc.lat, loc.lon])) map.current!.panTo([loc.lat, loc.lon]);
  }, [loc.lat, loc.lon]);

  useEffect(() => {
    group.current!.clearLayers();
    layers?.(group.current!);
    marker.current!.bringToFront();
    const bounds = group.current!.getBounds();
    if (fit && bounds.isValid()) map.current!.fitBounds(bounds);
  }, deps);

  return <div ref={el} className="map" />;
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
