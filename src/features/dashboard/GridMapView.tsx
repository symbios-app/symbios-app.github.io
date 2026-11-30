// Leaflet-kaart van de omgeving: gekleurde rastercellen of een WMS-laag, met de grens van het gebied erover.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { useMessages } from '../../app/preferences';
import type { Grid } from '../../data/live/grid';
import type { Area } from '../../data/types';
import { baseMap, escapeHtml } from '../map/baseMap';

export type Wms = { url: string; layers: string; attribution: string };

export default function GridMapView({ area, grid, colors, labels, wms, label, arrows }: {
  area: Area; grid: Grid; colors: (string | null)[]; labels: string[]; wms?: Wms; label: string;
  /** Windrichting per cel (graden, waar de wind vandaan komt): een pijl in de richting waarheen hij waait. */
  arrows?: (number | null)[];
}) {
  const t = useMessages();
  const element = useRef<HTMLDivElement>(null);
  const layers = useRef<{ map: L.Map; cells: L.LayerGroup; boundary: L.GeoJSON } | null>(null);

  useEffect(() => {
    const { map, destroy } = baseMap(element.current!, t.explore);
    const half = { lat: grid.step.lat / 2, lon: grid.step.lon / 2 };
    const lats = grid.points.map((p) => p.lat), lons = grid.points.map((p) => p.lon);
    map.fitBounds([[Math.min(...lats) - half.lat, Math.min(...lons) - half.lon], [Math.max(...lats) + half.lat, Math.max(...lons) + half.lon]]);
    const cells = L.layerGroup().addTo(map);
    const boundary = L.geoJSON({ type: 'MultiPolygon', coordinates: area.polygons } as GeoJSON.MultiPolygon, {
      interactive: false, style: { className: 'map-boundary' },
    }).addTo(map);
    layers.current = { map, cells, boundary };
    return () => {
      layers.current = null;
      destroy();
    };
  }, [area, grid, t.explore]);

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
