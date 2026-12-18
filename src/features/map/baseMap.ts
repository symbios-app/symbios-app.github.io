// Gedeelde kaartinstellingen: achtergrond, vertaalde knoppen en netjes meeschalen. In Nederland de grijze
// PDOK-kaart; die is buiten Nederland doorzichtig, en daaronder ligt OpenStreetMap (grijs gemaakt) voor de rest
// van de wereld. Tegels die helemaal binnen Nederland vallen, haalt de wereldkaart niet op.
import L from 'leaflet';
import { NETHERLANDS, tileInNetherlands } from '../../../shared/region';
import type { Messages } from '../../i18n';

const PDOK = 'https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/grijs/EPSG:3857/{z}/{x}/{y}.png';
const WORLD = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
/** Luchtfoto (Instellingen → Kaarten): in Nederland PDOK (Beeldmateriaal Nederland, CC BY 4.0), elders Sentinel-2
 * cloudless 2023 van EOX (CC BY-NC-SA 4.0, niet-commercieel; 10 m, dus vanaf zoom 15 niet scherper). */
const PDOK_PHOTO = 'https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg';
const WORLD_PHOTO = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/g/{z}/{y}/{x}.jpg';

/** OpenStreetMap, behalve waar de PDOK-kaart alles al bedekt. */
class WorldLayer extends L.TileLayer {
  getTileUrl(coords: L.Coords) {
    return coords.z >= 7 && tileInNetherlands(coords.x, coords.y, coords.z) ? EMPTY : super.getTileUrl(coords);
  }
}

/** Leaflet zet tekst in tooltips en popups als HTML; tekst uit een bron gaat daarom altijd hierdoorheen. */
export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * `photo`: luchtfoto in plaats van de kaart (niet bij de omgevingskaarten: daar ligt een gekleurd raster over).
 * `wheel`: 'always' zoomt altijd met het scrollwiel (de kaart van Verkennen, de kern van die pagina); 'focus' pas na een
 * klik op de kaart en tot de muis hem verlaat, zodat de pagina eromheen gewoon scrolt.
 */
export function baseMap(element: HTMLElement, labels: Messages['explore'], { photo = false, wheel = 'focus' as 'always' | 'focus' } = {}) {
  const map = L.map(element, { scrollWheelZoom: wheel === 'always', zoomSnap: 0.25, wheelPxPerZoomLevel: 90, zoomControl: false, minZoom: 2, worldCopyJump: true });
  if (wheel === 'focus') {
    map.on('click focus', () => map.scrollWheelZoom.enable());
    map.on('mouseout blur', () => map.scrollWheelZoom.disable());
  }
  L.control.zoom({ zoomInTitle: labels.zoomIn, zoomOutTitle: labels.zoomOut }).addTo(map);
  map.attributionControl.setPrefix(false);
  if (photo) {
    new WorldLayer(WORLD_PHOTO, { attribution: labels.photoWorldAttribution, maxZoom: 18, maxNativeZoom: 15, className: 'photo-tiles' }).addTo(map);
    L.tileLayer(PDOK_PHOTO, { attribution: labels.photoAttribution, maxZoom: 19, minZoom: 5, bounds: L.latLngBounds(NETHERLANDS), className: 'photo-tiles' }).addTo(map);
  } else {
    new WorldLayer(WORLD, { attribution: labels.worldAttribution, maxZoom: 18, className: 'base-tiles world-tiles' }).addTo(map);
    L.tileLayer(PDOK, { attribution: labels.attribution, maxZoom: 18, minZoom: 5, bounds: L.latLngBounds(NETHERLANDS), className: 'base-tiles' }).addTo(map);
  }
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
