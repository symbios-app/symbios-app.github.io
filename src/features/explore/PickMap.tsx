// Kaart om overal een plek te kiezen of een vlak te tekenen.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { useMessages } from '../../app/preferences';
import type { Point } from '../../../shared/geo';
import { baseMap } from '../map/baseMap';

const NATURA_WMS = 'https://service.pdok.nl/rvo/natura2000/wms/v1_0';
const NETHERLANDS: L.LatLngBoundsExpression = [[50.75, 3.35], [53.55, 7.22]];

export type PickMapProps = {
  spot: { lat: number; lon: number } | null;
  radius: number;
  /** null = niet aan het tekenen; anders de hoekpunten tot nu toe als [lon, lat]. */
  drawing: Point[] | null;
  natura: boolean;
  onPick: (lat: number, lon: number) => void;
  /** Geeft de kaart een manier om "het midden kiezen" (toetsenbord) te ondersteunen. */
  centreRef: { current: (() => { lat: number; lon: number }) | null };
};

export default function PickMap({ spot, radius, drawing, natura, onPick, centreRef }: PickMapProps) {
  const t = useMessages();
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const overlay = useRef<L.LayerGroup | null>(null);
  const wms = useRef<L.TileLayer.WMS | null>(null);
  const pick = useRef(onPick);
  useEffect(() => { pick.current = onPick; }, [onPick]);

  useEffect(() => {
    const created = baseMap(element.current!, t.explore);
    created.map.fitBounds(NETHERLANDS);
    created.map.on('click', (e: L.LeafletMouseEvent) => pick.current(+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)));
    wms.current = L.tileLayer.wms(NATURA_WMS, { layers: 'natura2000', format: 'image/png', transparent: true, opacity: 0.55, className: 'natura-tiles' });
    overlay.current = L.layerGroup().addTo(created.map);
    map.current = created.map;
    centreRef.current = () => {
      const c = created.map.getCenter();
      return { lat: +c.lat.toFixed(5), lon: +c.lng.toFixed(5) };
    };
    return () => {
      centreRef.current = null;
      map.current = null;
      overlay.current = null;
      created.destroy();
    };
  }, [t.explore, centreRef]);

  useEffect(() => {
    if (!map.current || !wms.current) return;
    if (natura) wms.current.addTo(map.current);
    else wms.current.remove();
  }, [natura, t.explore]);

  // Springen naar een nieuw gekozen plek als die buiten beeld ligt of via zoeken kwam.
  useEffect(() => {
    const current = map.current;
    if (!current || !spot) return;
    const target = L.latLng(spot.lat, spot.lon);
    const bounds = target.toBounds(radius * 6);
    if (!current.getBounds().contains(target) || current.getZoom() < 10) current.fitBounds(bounds, { maxZoom: 15 });
    // alleen bij een andere plek, niet bij elke straalwijziging
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spot?.lat, spot?.lon]);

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
