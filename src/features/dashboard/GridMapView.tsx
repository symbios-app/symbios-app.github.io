// Leaflet-kaart van de omgeving: gekleurde rastercellen of een WMS-laag, met de grens van het gebied erover.
// Staat de kaart na zoomen of schuiven 2 seconden stil, dan meldt hij de zichtbare uitsnede (onView).
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { useMessages } from '../../app/preferences';
import type { Box, Grid } from '../../data/live/grid';
import type { Area } from '../../data/types';
import { baseMap, escapeHtml } from '../map/baseMap';

export type Wms = { url: string; layers: string; attribution: string };

/** Zo lang moet de kaart stilstaan voordat een nieuwe uitsnede wordt opgevraagd. */
export const SETTLE_MS = 2000;

const boundsOf = (grid: Grid): L.LatLngBoundsExpression => {
  const half = { lat: grid.step.lat / 2, lon: grid.step.lon / 2 };
  const lats = grid.points.map((p) => p.lat), lons = grid.points.map((p) => p.lon);
  return [[Math.min(...lats) - half.lat, Math.min(...lons) - half.lon], [Math.max(...lats) + half.lat, Math.max(...lons) + half.lon]];
};

export default function GridMapView({ area, home, grid, colors, labels, wms, label, arrows, onView }: {
  area: Area;
  /** Het raster waarop de kaart opent (gebied plus omgeving). */
  home: Grid;
  /** Het raster dat nu getekend wordt (kan een ingezoomde uitsnede zijn). */
  grid: Grid;
  colors: (string | null)[]; labels: string[]; wms?: Wms; label: string;
  /** Windrichting per cel (graden, waar de wind vandaan komt): een pijl in de richting waarheen hij waait. */
  arrows?: (number | null)[];
  onView?: (box: Box) => void;
}) {
  const t = useMessages();
  const element = useRef<HTMLDivElement>(null);
  const layers = useRef<{ map: L.Map; cells: L.LayerGroup; boundary: L.GeoJSON } | null>(null);
  const report = useRef(onView);
  report.current = onView;

  useEffect(() => {
    const { map, destroy } = baseMap(element.current!, t.explore);
    map.fitBounds(boundsOf(home));
    const cells = L.layerGroup().addTo(map);
    const boundary = L.geoJSON({ type: 'MultiPolygon', coordinates: area.polygons } as GeoJSON.MultiPolygon, {
      interactive: false, style: { className: 'map-boundary' },
    }).addTo(map);
    layers.current = { map, cells, boundary };

    // Pas na de eerste plaatsing luisteren; elke beweging zet de klok opnieuw op 2 seconden.
    // Alleen na echt zoomen of een flinke verschuiving (> 10% van de uitsnede); kleine schokjes en het
    // aanpassen aan de schermgrootte vragen niets nieuws op.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = { zoom: map.getZoom(), center: map.getCenter() };
    const settle = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const b = map.getBounds();
        const zoom = map.getZoom(), center = map.getCenter();
        const moved = Math.abs(center.lat - last.center.lat) > (b.getNorth() - b.getSouth()) * 0.1
          || Math.abs(center.lng - last.center.lng) > (b.getEast() - b.getWest()) * 0.1;
        if (zoom === last.zoom && !moved) return;
        last = { zoom, center };
        report.current?.([[b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]]);
      }, SETTLE_MS);
    };
    const start = setTimeout(() => {
      map.on('movestart', () => clearTimeout(timer));
      map.on('moveend', settle);
    }, 0);
    return () => {
      clearTimeout(start);
      clearTimeout(timer);
      layers.current = null;
      destroy();
    };
  }, [area, home, t.explore]);

  useEffect(() => {
    const current = layers.current;
    if (!current) return;
    current.cells.clearLayers();
    if (wms) {
      L.tileLayer.wms(wms.url, { layers: wms.layers, format: 'image/png', transparent: true, opacity: 0.75, attribution: escapeHtml(wms.attribution) })
        .addTo(current.cells);
    } else {
      const half = { lat: grid.step.lat / 2, lon: grid.step.lon / 2 };
      grid.points.forEach((p, i) => {
        if (!colors[i]) return;
        L.rectangle([[p.lat - half.lat, p.lon - half.lon], [p.lat + half.lat, p.lon + half.lon]], {
          className: 'map-cell', fillColor: colors[i]!, fillOpacity: 0.72, weight: 1,
        }).bindTooltip(escapeHtml(labels[i])).addTo(current.cells);
        const from = arrows?.[i];
        if (from == null) return;
        L.marker([p.lat, p.lon], {
          interactive: false, keyboard: false,
          icon: L.divIcon({
            className: 'map-arrow', iconSize: [22, 22],
            html: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style="transform: rotate(${(from + 180) % 360}deg)"><path d="M12 3v16M6 9l6-6 6 6" /></svg>`,
          }),
        }).addTo(current.cells);
      });
    }
    current.boundary.bringToFront();
  }, [grid, colors, labels, wms, arrows]);

  return <div ref={element} className="map map-detail" role="region" aria-label={label} />;
}
