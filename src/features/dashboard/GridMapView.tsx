// Leaflet-kaart van de omgeving: rastercellen (rechthoeken, eventueel vervaagd) en/of punten, of een WMS-laag,
// met de grens van het gebied erover. Staat de kaart na zoomen of schuiven 2 seconden stil, dan meldt hij de
// zichtbare uitsnede (onView).
//
// Zoomgrenzen: verder inzoomen dan de resolutie van het model heeft geen zin (de bron geeft dan dezelfde waarde
// voor elke cel), dus de grootste zoom is die waarbij twee cellen van `minKm` de uitsnede vullen. Uitzoomen kan
// tot ±600 km en niet buiten een vak rond het gebied, zodat breedte en lengte altijd geldig blijven.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { useMessages } from '../../app/preferences';
import type { Box, Grid } from '../../data/live/grid';
import type { MapStyle } from '../../data/local';
import type { Area } from '../../data/types';
import { baseMap, escapeHtml } from '../map/baseMap';
import { MAX_SHIFT, zoomLimits } from '../map/zoom';

export type Wms = { url: string; layers: string; attribution: string };

/** Zo lang moet de kaart stilstaan voordat een nieuwe uitsnede wordt opgevraagd. */
export const SETTLE_MS = 2000;
const boundsOf = (grid: Grid): L.LatLngBoundsExpression => {
  const half = { lat: grid.step.lat / 2, lon: grid.step.lon / 2 };
  const lats = grid.points.map((p) => p.lat), lons = grid.points.map((p) => p.lon);
  return [[Math.min(...lats) - half.lat, Math.min(...lons) - half.lon], [Math.max(...lats) + half.lat, Math.max(...lons) + half.lon]];
};

const clampLat = (v: number) => Math.max(-85, Math.min(85, v));
const clampLon = (v: number) => Math.max(-180, Math.min(180, v));

export default function GridMapView({ area, home, grid, colors, labels, wms, label, arrows, onView, minKm, style, onLimit }: {
  area: Area;
  /** Het raster waarop de kaart opent (gebied plus omgeving). */
  home: Grid;
  /** Het raster dat nu getekend wordt (kan een ingezoomde uitsnede zijn). */
  grid: Grid;
  colors: (string | null)[]; labels: string[]; wms?: Wms; label: string;
  /** Windrichting per cel (graden, waar de wind vandaan komt): een pijl in de richting waarheen hij waait. */
  arrows?: (number | null)[];
  onView?: (box: Box) => void;
  /** Kleinste modelcel (km): bepaalt hoe ver je kunt inzoomen. */
  minKm: number;
  style: MapStyle;
  /** Meldt of de kaart op de grootste zinvolle zoom staat. */
  onLimit?: (atMax: boolean) => void;
}) {
  const t = useMessages();
  const element = useRef<HTMLDivElement>(null);
  const layers = useRef<{ map: L.Map; cells: L.LayerGroup; points: L.LayerGroup; boundary: L.GeoJSON } | null>(null);
  const report = useRef(onView);
  report.current = onView;
  const limit = useRef(onLimit);
  limit.current = onLimit;
  const minKmRef = useRef(minKm);
  const fadeRef = useRef(style.fade);
  fadeRef.current = style.fade;

  // Vervaging: een vervagingsfilter op de laag met cellen, in verhouding tot hoe groot een cel nu op het scherm is.
  const applyFade = (map: L.Map, cell: { lat: number; lon: number }) => {
    const pane = map.getPane('envCells');
    if (!pane) return;
    const centre = map.getCenter();
    const a = map.latLngToContainerPoint(centre);
    const b = map.latLngToContainerPoint([centre.lat + cell.lat, centre.lng + cell.lon]);
    const cellPx = Math.max(4, Math.min(Math.abs(b.x - a.x), Math.abs(b.y - a.y)));
    const px = (fadeRef.current / 100) * cellPx * 0.6;
    pane.style.filter = px > 0.5 ? `blur(${px.toFixed(1)}px)` : '';
  };
  const gridRef = useRef(grid);
  gridRef.current = grid;

  const applyLimits = (map: L.Map) => {
    const { min, max } = zoomLimits(map.getSize(), map.getCenter().lat, minKmRef.current);
    const now = map.getZoom();
    // Nooit zo krap dat de openingsuitsnede er niet meer in past.
    map.setMinZoom(Math.max(5, Math.min(min, now)));
    map.setMaxZoom(Math.max(max, Math.min(now, 18)));
    if (map.getZoom() > map.getMaxZoom()) map.setZoom(map.getMaxZoom());
    limit.current?.(map.getZoom() >= map.getMaxZoom());
  };

  useEffect(() => {
    const { map, destroy } = baseMap(element.current!, t.explore);
    map.createPane('envCells').style.zIndex = '410';
    map.createPane('envPoints').style.zIndex = '420';
    map.fitBounds(boundsOf(home));
    // Niet verder dan een vak rond het gebied schuiven: zo blijven breedte en lengte altijd geldig.
    const [[s, w], [n, e]] = area.bbox;
    map.setMaxBounds([[clampLat(s - MAX_SHIFT.lat), clampLon(w - MAX_SHIFT.lon)], [clampLat(n + MAX_SHIFT.lat), clampLon(e + MAX_SHIFT.lon)]]);
    map.options.maxBoundsViscosity = 1;
    applyLimits(map);
    const cells = L.layerGroup().addTo(map);
    const points = L.layerGroup().addTo(map);
    const boundary = L.geoJSON({ type: 'MultiPolygon', coordinates: area.polygons } as GeoJSON.MultiPolygon, {
      interactive: false, style: { className: 'map-boundary' },
    }).addTo(map);
    layers.current = { map, cells, points, boundary };

    // Alleen na echt zoomen of een flinke verschuiving (> 10% van de uitsnede); kleine schokjes en het
    // aanpassen aan de schermgrootte vragen niets nieuws op.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = { zoom: map.getZoom(), center: map.getCenter() };
    const settle = () => {
      clearTimeout(timer);
      applyFade(map, { lat: gridRef.current.step.lat, lon: gridRef.current.step.lon });
      limit.current?.(map.getZoom() >= map.getMaxZoom());
      timer = setTimeout(() => {
        const b = map.getBounds();
        const zoom = map.getZoom(), center = map.getCenter();
        const moved = Math.abs(center.lat - last.center.lat) > (b.getNorth() - b.getSouth()) * 0.1
          || Math.abs(center.lng - last.center.lng) > (b.getEast() - b.getWest()) * 0.1;
        if (zoom === last.zoom && !moved) return;
        last = { zoom, center };
        report.current?.([[clampLat(b.getSouth()), clampLon(b.getWest())], [clampLat(b.getNorth()), clampLon(b.getEast())]]);
      }, SETTLE_MS);
    };
    const start = setTimeout(() => {
      map.on('movestart', () => clearTimeout(timer));
      map.on('moveend', settle);
      map.on('resize', () => applyLimits(map));
    }, 0);
    return () => {
      clearTimeout(start);
      clearTimeout(timer);
      layers.current = null;
      destroy();
    };
  }, [area, home, t.explore]);

  // Een ander model (bv. van "nu" naar "dag") heeft een andere resolutie: de grootste zoom schuift mee.
  useEffect(() => {
    minKmRef.current = minKm;
    if (layers.current) applyLimits(layers.current.map);
  }, [minKm]);

  useEffect(() => {
    const current = layers.current;
    if (!current) return;
    current.cells.clearLayers();
    current.points.clearLayers();
    if (wms) {
      L.tileLayer.wms(wms.url, { layers: wms.layers, format: 'image/png', transparent: true, opacity: 0.75, attribution: escapeHtml(wms.attribution) })
        .addTo(current.cells);
      current.map.getPane('envCells')!.style.filter = '';
    } else {
      const half = { lat: grid.step.lat / 2, lon: grid.step.lon / 2 };
      const faded = style.fade > 0;
      grid.points.forEach((p, i) => {
        if (!colors[i]) return;
        if (style.cells) {
          L.rectangle([[p.lat - half.lat, p.lon - half.lon], [p.lat + half.lat, p.lon + half.lon]], {
            pane: 'envCells', className: 'map-cell', fillColor: colors[i]!, fillOpacity: faded ? 0.8 : 0.72, weight: faded ? 0 : 1,
          }).bindTooltip(escapeHtml(labels[i])).addTo(current.cells);
        }
        if (style.points) {
          L.circleMarker([p.lat, p.lon], { pane: 'envPoints', className: 'map-point', radius: 8, fillColor: colors[i]!, fillOpacity: 1, weight: 1.5 })
            .bindTooltip(escapeHtml(labels[i])).addTo(current.points);
        }
        const from = arrows?.[i];
        if (from == null) return;
        L.marker([p.lat, p.lon], {
          interactive: false, keyboard: false,
          icon: L.divIcon({
            className: 'map-arrow', iconSize: [22, 22],
            html: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style="transform: rotate(${(from + 180) % 360}deg)"><path d="M12 3v16M6 9l6-6 6 6" /></svg>`,
          }),
        }).addTo(current.points);
      });
      applyFade(current.map, grid.step);
    }
    current.boundary.bringToFront();
  }, [grid, colors, labels, wms, arrows, style.cells, style.points, style.fade]);

  return <div ref={element} className="map map-detail" role="region" aria-label={label} />;
}
