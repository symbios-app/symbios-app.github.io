// Gedeelde kaartinstellingen: achtergrond, vertaalde knoppen en netjes meeschalen. In Nederland de grijze
// PDOK-kaart; die is buiten Nederland doorzichtig, en daaronder ligt OpenStreetMap (grijs gemaakt) voor de rest
// van de wereld. Tegels die helemaal binnen Nederland vallen, haalt de wereldkaart niet op.
import L from 'leaflet';
import { NETHERLANDS, tileInNetherlands } from '../../../shared/region';
import type { Messages } from '../../i18n';

const PDOK = 'https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/grijs/EPSG:3857/{z}/{x}/{y}.png';
const WORLD = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** OpenStreetMap, behalve waar de PDOK-kaart alles al bedekt. */
class WorldLayer extends L.TileLayer {
  getTileUrl(coords: L.Coords) {
    return coords.z >= 7 && tileInNetherlands(coords.x, coords.y, coords.z) ? EMPTY : super.getTileUrl(coords);
  }
}

/** Leaflet zet tekst in tooltips en popups als HTML; tekst uit een bron gaat daarom altijd hierdoorheen. */
export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function baseMap(element: HTMLElement, labels: Messages['explore']) {
  const map = L.map(element, { scrollWheelZoom: false, zoomSnap: 0.25, zoomControl: false, minZoom: 2, worldCopyJump: true });
  L.control.zoom({ zoomInTitle: labels.zoomIn, zoomOutTitle: labels.zoomOut }).addTo(map);
  map.attributionControl.setPrefix(false);
  new WorldLayer(WORLD, { attribution: labels.worldAttribution, maxZoom: 18, className: 'base-tiles world-tiles' }).addTo(map);
  L.tileLayer(PDOK, { attribution: labels.attribution, maxZoom: 18, minZoom: 5, bounds: L.latLngBounds(NETHERLANDS), className: 'base-tiles' }).addTo(map);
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
