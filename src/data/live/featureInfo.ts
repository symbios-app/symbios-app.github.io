// Wat een kaartlaag over één punt zegt (WMS GetFeatureInfo als JSON). Alleen bij een klik. Bewaard wordt alleen de korte
// tekst, niet het antwoord zelf (dat bevat de hele vorm van het vlak).
import { featureInfoUrl, readFeatures, type Overlay, type ReadLabels } from '../../features/map/overlays';
import { HOUR, cached, getJson } from './http';

export function loadFeatureInfo(overlay: Overlay, lat: number, lon: number, zoom: number, labels: ReadLabels): Promise<string | null> {
  if (!overlay.wms || !overlay.read) return Promise.resolve(null);
  const url = featureInfoUrl(overlay.wms, lat, lon, Math.round(zoom));
  return cached(`kaartinfo:${labels.search}:${url}`, HOUR, async () =>
    readFeatures(overlay, await getJson('kaartinfo', url, { timeout: 20_000, retries: 1 }), labels));
}
