// Kaart met de gebieden. Wordt pas geladen als een pagina hem nodig heeft (Leaflet is groot).
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { useMessages } from '../../app/preferences';
import type { AreaSummary } from '../../data';
import { STATUS_SHAPE, statusOfScore } from '../../ui/components';
import { spread } from './spread';

const TILES = 'https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/grijs/EPSG:3857/{z}/{x}/{y}.png';
/** Aanraakdoelen van 28 px met een beetje lucht ertussen. */
const PIN_GAP = 31;
const NETHERLANDS: L.LatLngBoundsExpression = [[50.75, 3.35], [53.55, 7.22]];

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export default function AreasMap({ items, highlight }: { items: AreaSummary[]; highlight?: string }) {
  const t = useMessages();
  const navigate = useNavigate();
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef(new Map<string, { shape: L.Polygon; marker: L.Marker }>());

  useEffect(() => {
    const created = L.map(element.current!, { scrollWheelZoom: false, zoomSnap: 0.25, zoomControl: false }).fitBounds(NETHERLANDS);
    L.control.zoom({ zoomInTitle: t.areas.zoomIn, zoomOutTitle: t.areas.zoomOut }).addTo(created);
    created.on('popupopen', ({ popup }) => popup.getElement()?.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', t.areas.close));
    created.attributionControl.setPrefix(false);
    L.tileLayer(TILES, { attribution: t.areas.mapAttribution, maxZoom: 17, minZoom: 6 }).addTo(created);
    map.current = created;
    const resize = new ResizeObserver(() => created.invalidateSize());
    resize.observe(element.current!);
    return () => {
      resize.disconnect();
      created.remove();
      map.current = null;
    };
  }, [t.areas]);

  useEffect(() => {
    const current = map.current;
    if (!current) return;
    const group = L.layerGroup().addTo(current);
    const drawn = layers.current;
    for (const { area, health } of items) {
      const score = health.score === null ? null : Math.round(health.score);
      const status = statusOfScore(score);
      const label = `${area.name}: ${t.status[status]}${score === null ? '' : `, ${t.data.scoreLabel(score)}`} (${t.data.simulated})`;
      const shape = L.polygon(area.polygons, { className: `map-area map-area-${status}`, interactive: false }).addTo(group);
      const marker = L.marker(shape.getBounds().getCenter(), {
        title: label,
        icon: L.divIcon({
          className: `map-pin map-pin-${status}`,
          iconSize: [28, 28],
          html: `<svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><path d="${STATUS_SHAPE[status]}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg><span class="visually-hidden">${escape(label)}</span>`,
        }),
      }).addTo(group);

      const popup = document.createElement('div');
      popup.innerHTML = `<strong>${escape(area.name)}</strong><br>${t.status[status]}${score === null ? '' : `, ${score} / 100`}<br><span class="muted">${escape(t.data.simulated)}</span><br>`;
      const link = document.createElement('a');
      link.href = `/gebieden/${area.slug}`;
      link.textContent = t.areas.view;
      link.addEventListener('click', (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        navigate(`/gebieden/${area.slug}`);
      });
      popup.appendChild(link);
      marker.bindPopup(popup);
      drawn.set(area.slug, { shape, marker });
    }
    // Gebieden die op deze zoom op elkaar vallen: de punten een stukje uit elkaar zetten.
    const homes = [...drawn.values()].map(({ marker, shape }) => ({ marker, home: shape.getBounds().getCenter() }));
    const declutter = () => {
      const zoom = current.getZoom();
      const placed = spread(homes.map(({ home }) => current.project(home, zoom)), PIN_GAP);
      homes.forEach(({ marker }, i) => marker.setLatLng(current.unproject(L.point(placed[i].x, placed[i].y), zoom)));
    };
    current.on('zoomend', declutter);

    // Bij filteren naar de overgebleven gebieden kijken.
    const bounds = L.latLngBounds(items.flatMap(({ area }) => area.bbox));
    if (items.length && bounds.isValid()) current.fitBounds(bounds.pad(0.08), { maxZoom: 11, animate: false });
    declutter();
    return () => {
      current.off('zoomend', declutter);
      group.remove();
      drawn.clear();
    };
  }, [items, navigate, t]);

  useEffect(() => {
    for (const [slug, { shape, marker }] of layers.current) {
      const on = slug === highlight;
      shape.getElement()?.classList.toggle('on', on);
      marker.getElement()?.classList.toggle('on', on);
    }
  }, [highlight, items]);

  return <div ref={element} className="map" role="region" aria-label={t.areas.mapLabel} />;
}
