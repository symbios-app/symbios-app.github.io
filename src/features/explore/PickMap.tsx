// Kaart om overal een plek te kiezen of een vlak te tekenen. Begint bij de bezoeker (ongeveer, of precies als dat al
// mag), met de beschermde gebieden van de hele wereld (WDPA) erop.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { useLocale, useMessages } from '../../app/preferences';
import type { Point } from '../../../shared/geo';
import { baseMap } from '../map/baseMap';
import { currentDefaults } from '../../data/local';
import { preciseLocation, startLocation } from '../map/locate';
import { protectedLayer } from '../map/protectedLayer';
import type { Box } from '../../data/live/wdpa';

const NETHERLANDS: L.LatLngBoundsExpression = [[50.75, 3.35], [53.55, 7.22]];
/** Zoom bij een plek die ongeveer (±10 km) of precies bekend is. */
const ZOOM = { approximate: 10, precise: 13 };
const LOCATE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';

/** Het kader van de kaart als [west, zuid, oost, noord]. */
const boxOf = (map: L.Map): Box => {
  const b = map.getBounds();
  return [Math.max(-180, b.getWest()), Math.max(-85, b.getSouth()), Math.min(180, b.getEast()), Math.min(85, b.getNorth())];
};
const boundsOf = (box: Box) => L.latLngBounds([box[1], box[0]], [box[3], box[2]]);

export type PickMapProps = {
  /** `fly`: via zoeken gekozen, dus de kaart gaat erheen. Een klik op de kaart laat de kaart staan. */
  spot: { lat: number; lon: number; fly?: boolean } | null;
  /** Een kader om te tonen (een land of provincie uit het zoekveld); een nieuwe `key` toont het opnieuw. */
  view?: { box: Box; key: number } | null;
  /** Het kader na elke verschuiving of zoom. */
  onView?: (box: Box) => void;
  radius: number;
  /** null = niet aan het tekenen; anders de hoekpunten tot nu toe als [lon, lat]. */
  drawing: Point[] | null;
  /** De beschermde gebieden (WDPA) op de kaart. */
  natura: boolean;
  onPick: (lat: number, lon: number) => void;
  /** De precieze plek is niet beschikbaar (geweigerd of geen antwoord). */
  onLocateFailed?: () => void;
  /** Geeft de kaart een manier om "het midden kiezen" (toetsenbord) te ondersteunen. */
  centreRef: { current: (() => { lat: number; lon: number }) | null };
};

export default function PickMap({ spot, view, onView, radius, drawing, natura, onPick, onLocateFailed, centreRef }: PickMapProps) {
  const t = useMessages();
  const locale = useLocale();
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const overlay = useRef<L.LayerGroup | null>(null);
  const me = useRef<L.LayerGroup | null>(null);
  const wms = useRef<L.TileLayer | null>(null);
  const pick = useRef(onPick);
  const failed = useRef(onLocateFailed);
  const viewed = useRef(onView);
  const chosen = useRef(spot !== null || !!view);
  const firstView = useRef(view);
  useEffect(() => {
    pick.current = onPick; failed.current = onLocateFailed; viewed.current = onView; chosen.current = spot !== null || !!view;
  }, [onPick, onLocateFailed, onView, spot, view]);

  useEffect(() => {
    const created = baseMap(element.current!, t.explore, { photo: currentDefaults().basemap === 'photo', wheel: 'always' });
    const current = created.map;
    current.fitBounds(firstView.current ? boundsOf(firstView.current.box) : NETHERLANDS);
    current.on('moveend', () => viewed.current?.(boxOf(current)));
    viewed.current?.(boxOf(current));
    current.on('click', (e: L.LeafletMouseEvent) => pick.current(+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)));
    wms.current = protectedLayer(t.explore.protectedAttribution, locale);
    overlay.current = L.layerGroup().addTo(current);
    me.current = L.layerGroup().addTo(current);
    map.current = current;
    let alive = true;
    const showMe = (lat: number, lon: number) => {
      me.current?.clearLayers();
      if (me.current) L.circleMarker([lat, lon], { radius: 6, className: 'map-me', interactive: false, fillOpacity: 1 }).addTo(me.current);
    };

    // Beginnen bij de bezoeker, tenzij er al een plek gekozen is of de kaart intussen verschoven is (meeschalen met
    // de pagina telt niet: dat geeft geen movestart).
    let moved = false;
    current.once('movestart zoomstart', () => { moved = true; });
    void startLocation().then((found) => {
      if (!alive || !found || chosen.current || moved) return;
      current.setView([found.spot.lat, found.spot.lon], found.precise ? ZOOM.precise : ZOOM.approximate);
      if (found.precise) showMe(found.spot.lat, found.spot.lon);
    });

    // Knop "Mijn locatie": precies, met de vraag van de browser.
    const locate = new (L.Control.extend({
      options: { position: 'topleft' },
      onAdd: () => {
        const bar = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
        const button = L.DomUtil.create('a', 'map-locate', bar);
        button.href = '#';
        button.setAttribute('role', 'button');
        button.title = t.explore.myLocation;
        button.setAttribute('aria-label', t.explore.myLocation);
        button.innerHTML = LOCATE_ICON;
        L.DomEvent.disableClickPropagation(bar);
        L.DomEvent.on(button, 'click', (event) => {
          L.DomEvent.preventDefault(event);
          void preciseLocation().then((found) => {
            if (!alive) return;
            if (!found) return failed.current?.();
            current.setView([found.lat, found.lon], Math.max(current.getZoom(), ZOOM.precise));
            showMe(found.lat, found.lon);
          });
        });
        return bar;
      },
    }))();
    locate.addTo(current);
    centreRef.current = () => {
      const c = created.map.getCenter();
      return { lat: +c.lat.toFixed(5), lon: +c.lng.toFixed(5) };
    };
    return () => {
      alive = false;
      centreRef.current = null;
      map.current = null;
      overlay.current = null;
      me.current = null;
      created.destroy();
    };
  }, [t.explore, locale, centreRef]);

  useEffect(() => {
    if (!map.current || !wms.current) return;
    if (natura) wms.current.addTo(map.current);
    else wms.current.remove();
  }, [natura, t.explore]);

  // Naar een plek uit het zoekveld; een klik op de kaart laat de kaart staan (niet ineens ver inzoomen).
  useEffect(() => {
    const current = map.current;
    if (!current || !spot?.fly) return;
    current.fitBounds(L.latLng(spot.lat, spot.lon).toBounds(radius * 6), { maxZoom: 15 });
    // alleen bij een andere plek, niet bij elke straalwijziging
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spot?.lat, spot?.lon, spot?.fly]);

  // Een land of provincie uit het zoekveld: dat kader tonen.
  useEffect(() => {
    if (map.current && view) map.current.fitBounds(boundsOf(view.box));
  }, [view]);

  useEffect(() => {
    const group = overlay.current;
    if (!group || !map.current) return;
    group.clearLayers();
    map.current.getContainer().classList.toggle('drawing', drawing !== null);
    if (drawing) {
      const latlngs = drawing.map(([lon, lat]) => L.latLng(lat, lon));
      if (latlngs.length >= 3) L.polygon(latlngs, { className: 'map-boundary', interactive: false }).addTo(group);
      else if (latlngs.length === 2) L.polyline(latlngs, { className: 'map-boundary', interactive: false }).addTo(group);
      for (const point of latlngs) L.circleMarker(point, { radius: 5, className: 'map-corner', interactive: false, fillOpacity: 1 }).addTo(group);
    } else if (spot) {
      L.circle([spot.lat, spot.lon], { radius, className: 'map-boundary', interactive: false }).addTo(group);
      L.circleMarker([spot.lat, spot.lon], { radius: 5, className: 'map-corner', interactive: false, fillOpacity: 1 }).addTo(group);
    }
  }, [spot, radius, drawing, t.explore]);

  return <div ref={element} className="map map-explore" role="region" aria-label={t.explore.mapLabel} />;
}
