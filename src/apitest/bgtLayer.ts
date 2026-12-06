// Boskaart: bos en heide voor het beeld, vak voor vak. Ingezoomd uit de BGT, uitgezoomd uit TOP10NL.
import L from 'leaflet';
import { escapeHtml } from '../features/map/baseMap';
import { focusBounds } from './areas';
import { SOURCES, TYPES, cellsFor, forestCell, type ForestVlak, type Source } from './bgtData';

export const BGT_NAME = 'Bostype (BGT)';
export const BGT_MIN_ZOOM = 12;
export const BGT_DETAIL_ZOOM = 16;
const MAX_CELLS = 24;

/** Laag die zichzelf bijwerkt na verschuiven of zoomen zolang hij aan staat. */
export function bgtLayer(map: L.Map, status: (text: string) => void) {
  const group = L.layerGroup();
  const forest = L.layerGroup().addTo(group);
  const waiting = L.layerGroup().addTo(group);
  // Canvas: duizenden vlakken blijven vlot. Pas aanmaken als het kaartvlak bestaat.
  let renderer: L.Canvas | undefined;
  let request = 0;
  let timer: ReturnType<typeof setTimeout>;
  let current: Source | null = null;
  const drawn = new Set<string>();

  const clear = () => { forest.clearLayers(); waiting.clearLayers(); drawn.clear(); };
  const draw = (vlakken: ForestVlak[]) => vlakken.forEach((v) => {
    if (drawn.has(v.id)) return; // een vlak op de grens zit in twee vakken
    drawn.add(v.id);
    const rings = v.polygons.map((p) => p.map((r) => r.map(([lon, lat]): [number, number] => [lat, lon])));
    L.polygon(rings, { renderer, weight: 0.5, color: TYPES[v.type][1], fillColor: TYPES[v.type][1], fillOpacity: 0.65 })
      .bindTooltip(escapeHtml(`${TYPES[v.type][0]}, ${v.m2.toLocaleString('nl-NL')} m²${v.year ? ` (opname ${v.year})` : ''}`), { sticky: true })
      .addTo(forest);
  });

  async function load(id: number, source: Source) {
    // Met "alleen mijn gebied" het hele gebied, anders het beeld.
    const b = focusBounds() ?? map.getBounds();
    const cells = cellsFor({ west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() }, source);
    waiting.clearLayers();
    if (cells.length > MAX_CELLS) {
      status(`Dit vlak is te groot (${cells.length} vakken, hooguit ${MAX_CELLS}). Zoom verder in.`);
      return;
    }
    // Nog niet geladen vakken zichtbaar maken, anders lijkt het alsof daar geen bos is.
    const markers = new Map(cells.map((c) => [c.key, L.rectangle([[c.south, c.west], [c.north, c.east]], {
      renderer, color: '#555', weight: 1, dashArray: '4 6', fillColor: '#555', fillOpacity: 0.12, interactive: false,
    }).addTo(waiting)]));
    const stopped = () => id !== request;
    const queue = [...cells];
    let done = 0, incomplete = 0, failed = 0;
    const report = () => status(
      `${SOURCES[source].label}: ${done} van ${cells.length} vakken geladen, ${drawn.size.toLocaleString('nl-NL')} vlakken`
      + (done + failed < cells.length ? ' (grijs = nog bezig)' : '')
      + (incomplete ? ` · ${incomplete} vak(ken) niet volledig` : '')
      + (failed ? ` · ${failed} mislukt (rood), verschuif de kaart om opnieuw te proberen` : '') + '.');
    report();
    await Promise.all([0, 1, 2, 3].map(async () => {
      for (let cell = queue.shift(); cell && !stopped(); cell = queue.shift()) {
        try {
          const { vlakken, complete } = await forestCell(source, cell);
          if (stopped()) return;
          markers.get(cell.key)!.remove();
          draw(vlakken);
          if (!complete) incomplete++;
          done++;
        } catch {
          if (stopped()) return;
          markers.get(cell.key)!.setStyle({ color: '#b00020', fillColor: '#b00020' });
          failed++;
        }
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
    const source: Source = !focusBounds() && map.getZoom() >= BGT_DETAIL_ZOOM ? 'bgt' : 'top10';
    // Niet mengen: bij een andere bron, of bij te veel vlakken, opnieuw beginnen.
    if (source !== current || drawn.size > 20_000) clear();
    current = source;
    timer = setTimeout(() => load(id, source), 400);
  };
  group.on('add', () => {
    renderer ??= L.canvas({ pane: 'bgt', padding: 0.3 });
    map.on('moveend', refresh);
    refresh();
  });
  group.on('remove', () => { map.off('moveend', refresh); clearTimeout(timer); request++; current = null; clear(); });
  return group;
}

export const bgtInfo = {
  source: 'BGT en TOP10NL (Kadaster, PDOK)',
  explanation: 'Bos en heide, ingekleurd naar type: ver ingezoomd uit de BGT, daarbuiten uit TOP10NL.',
};
