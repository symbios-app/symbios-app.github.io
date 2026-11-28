// Boskaart uit de BGT: bos en heide voor het beeld, vak voor vak (PDOK heeft geen overzichtskaart).
import L from 'leaflet';
import { focusBounds } from './areas';
import { BGT_SOURCE, TYPES, cellsFor, forestCell, type Vlak } from './bgtData';

export const BGT_NAME = 'Bostype (BGT)';
export const BGT_MIN_ZOOM = 12;
const MAX_CELLS = 60;

/** Laag die zichzelf bijwerkt na verschuiven of zoomen zolang hij aan staat. */
export function bgtLayer(map: L.Map, status: (text: string) => void) {
  const group = L.layerGroup();
  // Canvas: duizenden vlakken blijven vlot. Pas aanmaken als het kaartvlak bestaat.
  let renderer: L.Canvas | undefined;
  let request = 0;
  let timer: ReturnType<typeof setTimeout>;
  const drawn = new Set<string>();

  const clear = () => { group.clearLayers(); drawn.clear(); };
  const draw = (vlakken: Vlak[]) => vlakken.forEach((v) => {
    if (drawn.has(v.id)) return; // een vlak op de grens zit in twee vakken
    drawn.add(v.id);
    const rings = v.polygons.map((p) => p.map((r) => r.map(([lon, lat]): [number, number] => [lat, lon])));
    L.polygon(rings, { renderer, weight: 0.5, color: TYPES[v.type][1], fillColor: TYPES[v.type][1], fillOpacity: 0.65 })
      .bindTooltip(`${TYPES[v.type][0]}, ${v.m2.toLocaleString('nl-NL')} m²`, { sticky: true }).addTo(group);
  });

  async function load(id: number) {
    // Met "alleen mijn gebied" het hele gebied, anders het beeld.
    const b = focusBounds() ?? map.getBounds();
    const cells = cellsFor({ west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() });
    if (cells.length > MAX_CELLS) {
      status(`Dit vlak is te groot (${cells.length} vakken, hooguit ${MAX_CELLS}). Zoom verder in.`);
      return;
    }
    const stopped = () => id !== request;
    const queue = [...cells];
    let done = 0, incomplete = 0, failed = 0;
    const report = () => status(
      `${drawn.size.toLocaleString('nl-NL')} vlakken · ${done} van ${cells.length} vakken geladen`
      + (incomplete ? ` · ${incomplete} vak(ken) niet volledig` : '')
      + (failed ? ` · ${failed} vak(ken) mislukt, verschuif de kaart om opnieuw te proberen` : '') + '.');
    report();
    await Promise.all([0, 1, 2].map(async () => {
      for (let cell = queue.shift(); cell && !stopped(); cell = queue.shift()) {
        try {
          const { vlakken, complete } = await forestCell(cell, stopped);
          if (stopped()) return;
          draw(vlakken);
          if (!complete) incomplete++;
        } catch {
          if (stopped()) return;
          failed++;
        }
        done++;
        report();
      }
    }));
  }

  const refresh = () => {
    clearTimeout(timer);
    const id = ++request;
    if (!map.hasLayer(group)) return;
    if (!focusBounds() && map.getZoom() < BGT_MIN_ZOOM) {
      clear();
      status(`Zoom verder in (niveau ${BGT_MIN_ZOOM} of hoger, nu ${map.getZoom()}).`);
      return;
    }
    if (drawn.size > 15_000) clear();
    timer = setTimeout(() => load(id), 400);
  };
  group.on('add', () => {
    renderer ??= L.canvas({ pane: 'bgt', padding: 0.3 });
    map.on('moveend', refresh);
    refresh();
  });
  group.on('remove', () => { map.off('moveend', refresh); clearTimeout(timer); request++; clear(); });
  return group;
}

export const bgtInfo = {
  source: BGT_SOURCE,
  explanation: 'Bos en heide uit de BGT, ingekleurd naar type.',
};
