// Kaart van één gebied met peilbuizen en waarnemingen als lagen.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { formatDate } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { lowerFirst } from '../../i18n';
import type { Area, SpeciesRecord, Well } from '../../data/types';
import { baseMap, escapeHtml } from '../map/baseMap';
import { addDays } from '../../../shared/dates';
import { FRESH_DAYS } from '../../../shared/fresh';
import { today } from './useSources';

export default function DetailMap({ area, wells, selected, records, onWell }: {
  area: Area; wells: Well[]; selected?: string; records: SpeciesRecord[]; onWell: (id: string) => void;
}) {
  const t = useMessages();
  const locale = useLocale();
  const element = useRef<HTMLDivElement>(null);
  const overlay = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const { map, destroy } = baseMap(element.current!, t.explore);
    const shape = L.geoJSON({ type: 'MultiPolygon', coordinates: area.polygons } as GeoJSON.MultiPolygon, {
      interactive: false, style: { className: 'map-boundary' },
    }).addTo(map);
    map.fitBounds(shape.getBounds(), { padding: [16, 16] });
    overlay.current = L.layerGroup().addTo(map);
    return () => {
      overlay.current = null;
      destroy();
    };
  }, [area, t.explore]);

  useEffect(() => {
    const group = overlay.current;
    if (!group) return;
    group.clearLayers();
    for (const record of records) {
      L.circleMarker([record.lat, record.lon], { radius: 4, weight: 1, className: 'map-observation', fillOpacity: 0.85 })
        .bindTooltip(escapeHtml(`${record.name}, ${formatDate(record.date, 'day', locale)}`))
        .addTo(group);
    }
    const recent = addDays(today(), -FRESH_DAYS);
    for (const well of wells) {
      const fresh = well.last >= recent;
      const label = `${t.dash.well} ${well.id}, ${lowerFirst(t.dash.lastMeasured(formatDate(well.last, 'day', locale)))}${fresh ? '' : ` (${t.dash.notCurrent})`}`;
      const chosen = well.id === selected;
      L.circleMarker([well.lat, well.lon], { radius: chosen ? 10 : fresh ? 8 : 5, weight: fresh || chosen ? 2.5 : 1.5, fillOpacity: fresh || chosen ? 1 : 0.28, className: `map-well${chosen ? ' on' : ''}${fresh ? '' : ' old'}` })
        .on('click', () => onWell(well.id)).bindTooltip(escapeHtml(label)).addTo(group);
    }
  }, [records, wells, selected, locale, t, area, onWell]);

  return <div ref={element} className="map map-detail" role="region" aria-label={t.dash.mapTitle} />;
}
