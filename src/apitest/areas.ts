// Gevolgde gebieden: bewaard in de browser, met "alleen mijn gebied" en een tekenstand.
import { useSyncExternalStore } from 'react';
import L from 'leaflet';
import { bboxOf, contains, hectares, pointInside, simplify, type Bbox, type Point, type Polygon } from './geo';

export type Area = { id: string; name: string; kind: 'natura' | 'getekend'; polygons: Polygon[]; bbox: Bbox; ha: number };
type State = { areas: Area[]; activeId: string; only: boolean; drawing: [number, number][] | null };

const STORE = 'gebieden';
function stored(): State {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? 'null');
    if (Array.isArray(s?.areas)) return { areas: s.areas, activeId: s.activeId ?? '', only: !!s.only, drawing: null };
  } catch { /* geblokkeerd of beschadigd */ }
  return { areas: [], activeId: '', only: false, drawing: null };
}

let state: State | undefined;
const listeners = new Set<() => void>();
export const getState = () => (state ??= stored());

export function update(change: Partial<State>) {
  state = { ...getState(), ...change };
  try {
    localStorage.setItem(STORE, JSON.stringify({ areas: state.areas, activeId: state.activeId, only: state.only }));
  } catch { /* vol: geldt dan alleen nu */ }
  listeners.forEach((l) => l());
}

export const useAreas = () => useSyncExternalStore(
  (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, getState);

export const activeArea = (s = getState()) => s.areas.find((a) => a.id === s.activeId) ?? null;
/** Het gebied waartoe alle gegevens beperkt moeten worden, of null. */
export const focusArea = (s = getState()) => (s.only ? activeArea(s) : null);

export const inFocus = (lat: number, lon: number) => {
  const area = focusArea();
  return !area || contains(area.polygons, lat, lon);
};
export const focusBounds = () => {
  const area = focusArea();
  return area ? L.latLngBounds(area.bbox) : null;
};
export const centreOf = (area: Area) => ({ ...pointInside(area.polygons), view: area.bbox });

export function addArea(name: string, kind: Area['kind'], polygons: Polygon[]) {
  // ±20 m: genoeg detail, klein genoeg om te bewaren.
  const small = polygons.map((p) => p.map((r) => simplify(r, 0.0002)).filter((r) => r.length >= 4)).filter((p) => p.length);
  const area: Area = {
    id: `${Date.now()}`, name, kind, polygons: small, bbox: bboxOf(small), ha: Math.round(hectares(small)),
  };
  const others = getState().areas.filter((a) => !(kind === 'natura' && a.kind === 'natura' && a.name === name));
  update({ areas: [...others, area], activeId: area.id, drawing: null });
  return area;
}

export function removeArea(id: string) {
  update({ areas: getState().areas.filter((a) => a.id !== id), activeId: '', only: false });
}

export const closeRing = (points: [number, number][]): Point[] => {
  const ring = points.map(([lat, lon]): Point => [+lon.toFixed(5), +lat.toFixed(5)]);
  return [...ring, ring[0]];
};

/** Welke beeldpunten van een rekenraster (kaartprojectie, rij 0 = noord) in het gebied liggen. */
export function maskRaster(area: Area, bounds: L.LatLngBounds, width: number, height: number): boolean[] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const sw = L.CRS.EPSG3857.project(bounds.getSouthWest());
  const ne = L.CRS.EPSG3857.project(bounds.getNorthEast());
  ctx.beginPath();
  for (const polygon of area.polygons) {
    for (const ring of polygon) {
      ring.forEach(([lon, lat], i) => {
        const p = L.CRS.EPSG3857.project(L.latLng(lat, lon));
        const x = ((p.x - sw.x) / (ne.x - sw.x)) * width;
        const y = ((ne.y - p.y) / (ne.y - sw.y)) * height;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.closePath();
    }
  }
  ctx.fill('evenodd');
  const { data } = ctx.getImageData(0, 0, width, height);
  return Array.from({ length: width * height }, (_, i) => data[i * 4 + 3] > 127);
}
