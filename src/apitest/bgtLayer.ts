// Kaartlaag "Bostype (BGT)": vlakken voor het beeld, alleen ver ingezoomd (PDOK heeft geen overzichtskaart).
import L from 'leaflet';
import { BGT_SOURCE, TYPES, fetchBgt, type Vlak } from './bgtData';

export const BGT_NAME = 'Bostype (BGT)';
export const BGT_MIN_ZOOM = 16;
const LIMIT = 1000;

export function drawVlakken(group: L.LayerGroup, vlakken: Vlak[], options: { pane?: string; highlight?: Vlak } = {}) {
  vlakken.forEach((v) => {
    const rings = v.polygons.map((p) => p.map((r) => r.map(([lon, lat]): [number, number] => [lat, lon])));
    const active = v === options.highlight;
    L.polygon(rings, {
      pane: options.pane ?? 'overlayPane', color: active ? '#000' : TYPES[v.type][1], weight: active ? 3 : 1,
      fillColor: TYPES[v.type][1], fillOpacity: v.type === 'overig' ? 0.3 : 0.6,
    }).bindTooltip(`${TYPES[v.type][0]} (${v.bgt}), ${v.m2.toLocaleString('nl-NL')} m²`, { sticky: true }).addTo(group);
  });
}

/** Laag die zichzelf bijwerkt na verschuiven of zoomen zolang hij aan staat. */
export function bgtLayer(map: L.Map, status: (text: string) => void) {
  const group = L.layerGroup();
  let request = 0;
  let timer: ReturnType<typeof setTimeout>;

  const refresh = () => {
    clearTimeout(timer);
    const id = ++request;
    if (!map.hasLayer(group)) return;
    if (map.getZoom() < BGT_MIN_ZOOM) {
      group.clearLayers();
      status(`Zoom verder in (niveau ${BGT_MIN_ZOOM} of hoger, nu ${map.getZoom()}).`);
      return;
    }
    status('Laden…');
    timer = setTimeout(async () => {
      const b = map.getBounds();
      try {
        const { vlakken, more } = await fetchBgt({ west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() }, LIMIT);
        if (id !== request) return;
        group.clearLayers();
        drawVlakken(group, vlakken, { pane: 'bgt' });
        status(`${vlakken.length} vlakken${more ? ` (meer dan ${LIMIT}: zoom verder in voor alles)` : ''}.`);
      } catch (e) {
        if (id === request) status((e as Error).message);
      }
    }, 400);
  };
  group.on('add', () => { map.on('moveend', refresh); refresh(); });
  group.on('remove', () => { map.off('moveend', refresh); clearTimeout(timer); request++; group.clearLayers(); });
  return group;
}

export const bgtInfo = {
  source: BGT_SOURCE,
  explanation: 'Begroeide terreindelen uit de BGT, ingekleurd naar bostype.',
};
