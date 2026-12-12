// Kaart van één gebied met peilbuizen en waarnemingen als lagen.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { formatDate } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { lowerFirst } from '../../i18n';
import type { Area, SpeciesRecord, Well } from '../../data/types';
import { clickable, loadFeatureInfo } from '../../data/live/featureInfo';
import { SOURCES } from '../../data/variables';
import { baseMap, escapeHtml } from '../map/baseMap';
import { currentDefaults } from '../../data/local';
import type { NearFire } from '../../data/live/fires';
import type { Overlay } from '../map/overlays';
import { protectedLayer } from '../map/protectedLayer';
import { addDays } from '../../../shared/dates';
import { FRESH_DAYS } from '../../../shared/fresh';
import { today } from './useSources';

const NO_FIRES: NearFire[] = [];

export default function DetailMap({ area, wells, selected, records, onWell, overlay, onTrouble, fires = NO_FIRES }: {
  area: Area; wells: Well[]; selected?: string; records: SpeciesRecord[]; onWell: (id: string) => void;
  /** Brandhaarden in of tot 1 km om het gebied (NASA FIRMS). */
  fires?: NearFire[];
  /** Een kaartlaag van de bron zelf (WMS/WMTS), onder de grens en de punten. */
  overlay?: Overlay;
  /** Een tegel van de kaartlaag bleef na twee nieuwe pogingen mislukken. */
  onTrouble?: () => void;
}) {
  const t = useMessages();
  const locale = useLocale();
  const element = useRef<HTMLDivElement>(null);
  const points = useRef<L.LayerGroup | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    const { map, destroy } = baseMap(element.current!, t.explore, { photo: currentDefaults().basemap === 'photo' });
    const shape = L.geoJSON({ type: 'MultiPolygon', coordinates: area.polygons } as GeoJSON.MultiPolygon, {
      interactive: false, style: { className: 'map-boundary' },
    }).addTo(map);
    map.fitBounds(shape.getBounds(), { padding: [16, 16] });
    // Kaartlagen liggen boven de achtergrond en onder de grens en de punten.
    map.createPane('kaartlaag').style.zIndex = '350';
    points.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      points.current = null;
      mapRef.current = null;
      destroy();
    };
  }, [area, t.explore]);

  useEffect(() => {
    const group = points.current;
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
      L.circleMarker([well.lat, well.lon], { radius: chosen ? 10 : fresh ? 8 : 6, weight: 2.5, fillOpacity: fresh || chosen ? 1 : 0.95, bubblingMouseEvents: false, className: `map-well${chosen ? ' on' : ''}${fresh ? '' : ' old'}` })
        .on('click', () => onWell(well.id)).bindTooltip(escapeHtml(label)).addTo(group);
    }
    for (const fire of fires) {
      L.circleMarker([fire.lat, fire.lon], { radius: 6, weight: 2, className: 'map-fire', fillOpacity: 1 })
        .bindTooltip(escapeHtml(t.dash.fireSeen(formatDate(fire.date, 'day', locale), fire.time)))
        .addTo(group);
    }
  }, [records, wells, selected, locale, t, area, onWell, fires]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !overlay) return;
    const credit = [SOURCES[overlay.source].name, overlay.credit].filter(Boolean).join(' · ');
    const options = {
      opacity: overlay.opacity, pane: 'kaartlaag', attribution: escapeHtml(credit), maxZoom: 19, minZoom: overlay.minZoom ?? 0,
      ...(overlay.region ? { bounds: L.latLngBounds(overlay.region) } : {}),
    };
    const layer = overlay.custom === 'wdpa'
      ? protectedLayer(t.explore.protectedAttribution, locale, overlay.opacity, 'kaartlaag')
      : overlay.wms
        ? L.tileLayer.wms(overlay.wms.url, { layers: overlay.wms.layer, format: 'image/png', transparent: true, version: '1.3.0', ...options } as L.WMSOptions)
        : L.tileLayer(overlay.tiles!, options);
    // Een mislukte tegel (bv. 503 bij een drukke bron) nog twee keer proberen; daarna melden in plaats van een stille lege plek.
    let told = false;
    const timers: number[] = [];
    layer.on('tileerror', ({ tile }) => {
      const img = tile as HTMLImageElement;
      const tries = Number(img.dataset.tries ?? 0);
      if (tries < 2) {
        img.dataset.tries = String(tries + 1);
        const src = img.src;
        timers.push(window.setTimeout(() => { img.src = `${src}${src.includes('?') ? '&' : '?'}poging=${tries + 1}`; }, 1500 * (tries + 1)));
      } else if (!told) {
        told = true;
        onTrouble?.();
      }
    });
    layer.addTo(map);
    // Klik: wat de bron op dat punt zegt. Tekst uit de bron gaat altijd door escapeHtml().
    const name = t.layers[overlay.id].name;
    const show = (popup: L.Popup, body: string) => popup.setContent(`<strong>${escapeHtml(name)}</strong><br>${body}`);
    const click = (e: L.LeafletMouseEvent) => {
      const popup = L.popup({ maxWidth: 280 }).setLatLng(e.latlng);
      show(popup, escapeHtml(t.layers.loading)).openOn(map);
      loadFeatureInfo(overlay, e.latlng.lat, e.latlng.lng, map.getZoom(), { search: t.layers.search, locale, nitrogenUnit: t.layers.nitrogenUnit })
        .then((found) => show(popup, found ? escapeHtml(found).split('\n').join('<br>') : escapeHtml(t.layers.nothing)))
        .catch(() => show(popup, escapeHtml(t.layers.failed)));
    };
    if (clickable(overlay)) map.on('click', click);
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      map.off('click', click);
      map.closePopup();
      layer.remove();
    };
  }, [overlay, area, t, locale, onTrouble]);

  return <div ref={element} className="map map-detail" role="region" aria-label={t.dash.mapRegion} />;
}
