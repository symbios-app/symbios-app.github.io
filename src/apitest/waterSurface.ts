// Tekent de grondwaterschatting als één afbeelding in kaartprojectie.
import L from 'leaflet';
import { estimate, type Level } from './waterEstimate';
import type { RGBA } from './palette';

const WIDTH = 320;

export function waterSurface(levels: Level[], radius: number, color: (v: number) => RGBA, opacity: number, pane = 'overlayPane') {
  if (!levels.length) return null;
  let bounds = L.latLngBounds(levels.map((p) => [p.lat, p.lon]));
  const pad = L.latLng(bounds.getCenter()).toBounds(radius * 2);
  const dLat = (pad.getNorth() - pad.getSouth()) / 2, dLon = (pad.getEast() - pad.getWest()) / 2;
  bounds = L.latLngBounds(
    [bounds.getSouth() - dLat, bounds.getWest() - dLon], [bounds.getNorth() + dLat, bounds.getEast() + dLon]);

  const sw = L.CRS.EPSG3857.project(bounds.getSouthWest());
  const ne = L.CRS.EPSG3857.project(bounds.getNorthEast());
  const height = Math.max(1, Math.min(640, Math.round((WIDTH * (ne.y - sw.y)) / (ne.x - sw.x))));
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(WIDTH, height);
  const west = bounds.getWest(), span = bounds.getEast() - west;
  for (let y = 0; y < height; y++) {
    const lat = L.CRS.EPSG3857.unproject(L.point(sw.x, ne.y - ((y + 0.5) / height) * (ne.y - sw.y))).lat;
    for (let x = 0; x < WIDTH; x++) {
      const e = estimate(levels, lat, west + ((x + 0.5) / WIDTH) * span, radius);
      if (!e) continue;
      const [r, g, b, a] = color(e.value);
      image.data.set([r, g, b, Math.round(a * e.alpha)], (y * WIDTH + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  return L.imageOverlay(canvas.toDataURL(), bounds, { opacity, pane });
}
