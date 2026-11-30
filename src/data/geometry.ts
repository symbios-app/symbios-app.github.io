import type { Area, LatLon } from './types';

/** Ligt het punt in het gebied? (even-oneven over alle ringen, dus gaten tellen niet mee) */
export function inArea(area: Pick<Area, 'polygons'>, [lat, lon]: LatLon) {
  let inside = false;
  for (const polygon of area.polygons) {
    for (const ring of polygon) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [aLat, aLon] = ring[i];
        const [bLat, bLon] = ring[j];
        if (aLat > lat !== bLat > lat && lon < ((bLon - aLon) * (lat - aLat)) / (bLat - aLat) + aLon) inside = !inside;
      }
    }
  }
  return inside;
}

/** Een willekeurig punt binnen het gebied. */
export function pointIn(area: Pick<Area, 'polygons' | 'bbox'>, random: () => number): LatLon {
  const [[south, west], [north, east]] = area.bbox;
  for (let i = 0; i < 60; i++) {
    const point: LatLon = [south + random() * (north - south), west + random() * (east - west)];
    if (inArea(area, point)) return [+point[0].toFixed(5), +point[1].toFixed(5)];
  }
  return area.polygons[0][0][0]; // zeer smal gebied: dan op de rand
}
