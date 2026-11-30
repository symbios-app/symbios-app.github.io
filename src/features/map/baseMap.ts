// Gedeelde kaartinstellingen: PDOK-achtergrond, vertaalde knoppen en netjes meeschalen.
import L from 'leaflet';
import type { Messages } from '../../i18n';

const TILES = 'https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/grijs/EPSG:3857/{z}/{x}/{y}.png';

export const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function baseMap(element: HTMLElement, labels: Messages['explore']) {
  const map = L.map(element, { scrollWheelZoom: false, zoomSnap: 0.25, zoomControl: false });
  L.control.zoom({ zoomInTitle: labels.zoomIn, zoomOutTitle: labels.zoomOut }).addTo(map);
  map.attributionControl.setPrefix(false);
  L.tileLayer(TILES, { attribution: labels.attribution, maxZoom: 18, minZoom: 5 }).addTo(map);
  map.on('popupopen', ({ popup }) => popup.getElement()?.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', labels.close));
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => map.invalidateSize());
  resize?.observe(element);
  return {
    map,
    destroy: () => {
      resize?.disconnect();
      map.remove();
    },
  };
}
