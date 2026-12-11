// Wat een kaartlaag over één punt zegt (WMS GetFeatureInfo als JSON). Alleen bij een klik. Bewaard wordt alleen de korte
// tekst, niet het antwoord zelf (dat bevat de hele vorm van het vlak).
import { featureInfoUrl, readFeatures, type Overlay, type ReadLabels } from '../../features/map/overlays';
import { HOUR, cached, getJson } from './http';
import { sitesAt } from './wdpa';

/** Of een klik op deze laag iets oplevert. */
export const clickable = (overlay: Overlay) => !!overlay.read || overlay.custom === 'wdpa';

export function loadFeatureInfo(overlay: Overlay, lat: number, lon: number, zoom: number, labels: ReadLabels): Promise<string | null> {
  // Beschermde gebieden: de namen en de soort bescherming op dat punt (de puntquery van Verkennen, ook bewaard).
  if (overlay.custom === 'wdpa') {
    return sitesAt(lat, lon).then((sites) => (sites.length ? sites.map((s) => (s.designation ? `${s.name} (${s.designation})` : s.name)).join('\n') : null));
  }
  if (!overlay.wms || !overlay.read) return Promise.resolve(null);
  const url = featureInfoUrl(overlay.wms, lat, lon, Math.round(zoom));
  return cached(`kaartinfo:${labels.locale}:${url}`, HOUR, async () =>
    readFeatures(overlay, await getJson('kaartinfo', url, { timeout: 20_000, retries: 1 }), labels));
}
