// WMS-kaartlagen die op elke kaart aan of uit kunnen. Tegels komen rechtstreeks van de bron.
// Niet opgenomen (onbereikbaar bij controle op 28-11-2026): ESA WorldCover (Terrascope) en EEA Natura 2000.
import L from 'leaflet';

export type Overlay = {
  id: string; name: string; url: string; options: Record<string, unknown>;
  legend: string; source: string; date: string;
};

const EFFIS = 'https://maps.effis.emergency.copernicus.eu';
const legend = (url: string, layer: string) =>
  `${url}?service=WMS&version=1.3.0&request=GetLegendGraphic&sld_version=1.1.0&layer=${layer}&format=image/png&STYLE=default`;
const today = () => new Date().toISOString().slice(0, 10);

const fwi = (id: string, name: string, path: string, layer: string, source: string): Overlay => ({
  id, name, url: `${EFFIS}/${path}`, options: { layers: layer, time: today(), opacity: 0.6 },
  legend: legend(`${EFFIS}/${path}`, layer), source, date: `verwachting voor ${today()}`,
});

export const OVERLAYS: Overlay[] = [
  {
    id: 'ahn', name: 'AHN-hoogte (klik voor hoogte)', url: 'https://service.pdok.nl/rws/ahn/wms/v1_0',
    options: { layers: 'dtm_05m', opacity: 0.7 },
    legend: legend('https://service.pdok.nl/rws/ahn/wms/v1_0', 'dtm_05m'),
    source: 'Actueel Hoogtebestand Nederland (PDOK, CC0), maaiveld 0,5 m', date: 'inwinjaar verschilt per gebied',
  },
  {
    id: 'bodemkaart', name: 'Bodemkaart 1:50.000', url: 'https://service.pdok.nl/bzk/bro-bodemkaart/wms/v1_0',
    options: { layers: 'soilarea', opacity: 0.6 },
    legend: 'https://service.pdok.nl/tno/bro-bodemkaart/wms/v1_0/legend/soilarea/soilslope.png',
    source: 'BRO Bodemkaart, Wageningen Environmental Research (PDOK, CC0)', date: 'actuele versie bij PDOK',
  },
  fwi('fwi', 'Brandrisico FWI (Europa, ±10 km)', 'effis', 'mf010.fwi', 'EFFIS, Copernicus Emergency Management Service (Météo-France-model)'),
  fwi('fwi-gwis', 'Brandrisico FWI (ECMWF, wereld)', 'gwis', 'ecmwf.fwi', 'GWIS, Copernicus Emergency Management Service (ECMWF-model)'),
];

export const makeLayer = (o: Overlay) => L.tileLayer.wms(o.url, {
  format: 'image/png', transparent: true, version: '1.3.0', pane: 'wms-onder', attribution: o.source, ...o.options,
} as L.WMSOptions);

const STORE = 'kaartlagen';
export function activeOverlays(): string[] {
  try { return JSON.parse(localStorage.getItem(STORE) ?? '[]'); } catch { return []; }
}
export function saveOverlays(ids: string[]) {
  try { localStorage.setItem(STORE, JSON.stringify(ids)); } catch { /* alleen deze kaart */ }
}
