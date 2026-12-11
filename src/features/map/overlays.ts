// Kaartlagen over het leefgebied: kant-en-klare kaartdiensten van de bron zelf, rechtstreeks in de kaart (geen eigen
// server, geen quota). Gecontroleerd op 6-12-2026: GetCapabilities, EPSG:3857, CORS en GetFeatureInfo als JSON.
// Niet opgenomen: Copernicus HRL bladtype en boomkroonbedekking (EEA-kaartdienst gaf 503 bij de controle).
import type { Bbox } from '../../../shared/geo';
import { NETHERLANDS, insideBox } from '../../../shared/region';
import { formatNumber } from '../../charts/format';
import type { SourceId } from '../../data/types';

export type OverlayId = 'soilmap' | 'habitat' | 'natureNetwork' | 'landcover' | 'farmland' | 'nitrogen' | 'protected' | 'treeLoss';

type Properties = Record<string, unknown>;
/** Woorden en notatie in de taal van de lezer. */
export type ReadLabels = { search: string; locale: string; nitrogenUnit: string };

export type Overlay = {
  id: OverlayId;
  source: SourceId;
  /** Waar de laag bestaat; null = de hele wereld. */
  region: Bbox | null;
  /** Een WMS-laag, of een tegeladres met {z}/{x}/{y}. */
  wms?: { url: string; layer: string };
  tiles?: string;
  opacity: number;
  /** Pas vanaf dit zoomniveau: de dienst tekent de laag alleen ingezoomd (bv. de BRP vanaf 1:50.000). */
  minZoom?: number;
  /** Extra vermelding die de licentie vraagt (bv. bij ESA WorldCover). */
  credit?: string;
  /** Kleuren van de klassen, in de volgorde van de legenda van de bron (de namen staan in i18n). */
  legend?: string[];
  /** Wat een klik op de kaart oplevert (GetFeatureInfo, JSON); null als het punt niets heeft. */
  read?: (properties: Properties, labels: ReadLabels) => string | null;
  /** Een eigen laag in plaats van WMS of tegels: de beschermde gebieden van de WDPA (src/features/map/protectedLayer.ts). */
  custom?: 'wdpa';
};

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** "ZGH9190 [Zoekgebied] Oude eikenbossen, 100%, 13322.11m2, Onbekend;" → "H9190 Oude eikenbossen (zoekgebied), 100%". */
export function habitatTypes(value: unknown, search: string): string | null {
  const raw = text(value);
  if (!raw) return null;
  const parts = raw.split(';').map((entry) => entry.trim()).filter(Boolean).map((entry) => {
    const [head, share] = entry.split(',').map((p) => p.trim());
    const match = /^(ZG)?(H\w+)\s*(\[[^\]]*\])?\s*(.*)$/.exec(head);
    if (!match) return head;
    const [, zone, code, , name] = match;
    return `${code} ${name}${zone ? ` (${search})` : ''}${share && /%$/.test(share) ? `, ${share}` : ''}`;
  });
  return parts.length ? parts.join('; ') : null;
}

export const OVERLAYS: Overlay[] = [
  {
    id: 'soilmap', source: 'bodemkaart', region: NETHERLANDS, opacity: 0.6,
    wms: { url: 'https://service.pdok.nl/bzk/bro-bodemkaart/wms/v1_0', layer: 'soilarea' },
    read: (p) => {
      const name = text(p.first_soilname) ?? text(p.normal_soilprofile_name);
      const code = text(p.soilcode);
      return name ? `${name}${code ? ` (${code})` : ''}` : null;
    },
  },
  {
    id: 'habitat', source: 'habitattypen', region: NETHERLANDS, opacity: 0.65,
    wms: { url: 'https://geoservices.portaalnatuurenlandschap.nl/geoserver/IMNa_NDVH/wms', layer: 'ndvh_habitat_tc_all' },
    // Kleuren uit de legenda van BIJ12 (GetLegendGraphic), in dezelfde volgorde als layers.habitat.legend.
    legend: ['#0000ff', '#ffff00', '#00ffff', '#ff0000', '#c88200', '#00ff00', '#ff00ff', '#6e1e00', '#c8c8c8'],
    read: (p, l) => {
      const types = habitatTypes(p.habitat_types, l.search);
      const year = text(p.veldsituatie_datum)?.slice(0, 4);
      return types ? `${types}${year ? ` · ${year}` : ''}` : null;
    },
  },
  {
    id: 'natureNetwork', source: 'nnn', region: NETHERLANDS, opacity: 0.7,
    wms: { url: 'https://ogc-geoservices.bij12.nl/geoserver/IMNa_IKN/wms', layer: 'natuur_netwerk_nederland' },
    legend: ['#b8d4b8'],
    read: (p) => {
      const kind = text(p.beleid_type_desc);
      const basis = text(p.beleid_bron_naam);
      return kind || basis ? [kind, basis].filter(Boolean).join(' · ') : null;
    },
  },
  {
    id: 'landcover', source: 'worldcover', region: null, opacity: 0.6,
    credit: '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium',
    tiles: 'https://wmts.terrascope.be/?service=WMTS&request=GetTile&version=1.0.0&layer=esa-worldcover-map-10m-2021-v2_map&style=default&tilematrixset=EPSG:3857&tilematrix={z}&tilecol={x}&tilerow={y}&format=image/png&TIME=2021-01-01',
    // De elf klassen van ESA WorldCover met hun vaste kleuren (productbeschrijving), in de volgorde van layers.landcover.legend.
    legend: ['#006400', '#ffbb22', '#ffff4c', '#f096ff', '#fa0000', '#b4b4b4', '#f0f0f0', '#0064c8', '#0096a0', '#00cf75', '#fae6a0'],
  },
  {
    // Beschermde gebieden wereldwijd (WDPA), dezelfde laag als op Verkennen; een klik zegt welke gebieden er liggen.
    id: 'protected', source: 'wdpa', region: null, opacity: 0.55, custom: 'wdpa',
  },
  {
    // Boomkroonverlies 2001–2023 (Hansen e.a., Landsat 30 m) van Global Forest Watch. Versie 1.11: alleen pixels met
    // verlies, de rest doorzichtig (nieuwere versies kleuren ook bos zonder verlies). Rood = verlies, donkerder = minder.
    id: 'treeLoss', source: 'gfw', region: null, opacity: 0.8,
    credit: 'Hansen/UMD/Google/USGS/NASA',
    tiles: 'https://tiles.globalforestwatch.org/umd_tree_cover_loss/v1.11/tcd_30/{z}/{x}/{y}.png',
    legend: ['#ff0000'],
  },
  {
    // Menselijke invloed: landbouw rondom. De dienst tekent de percelen pas vanaf 1:50.000 (± zoom 13).
    id: 'farmland', source: 'brp', region: NETHERLANDS, opacity: 0.7, minZoom: 13,
    wms: { url: 'https://service.pdok.nl/rvo/brpgewaspercelen/wms/v1_0', layer: 'BrpGewas' },
    // Kleuren uit de legenda van PDOK, in de volgorde van layers.farmland.legend.
    legend: ['#a3ff73', '#ffffbe', '#38a800', '#b2b2b2', '#d7c29e'],
    read: (p) => {
      const crop = text(p.gewas);
      const year = text(p.jaar);
      return crop ? `${crop}${year ? ` · ${year}` : ''}` : null;
    },
  },
  {
    // Totale stikstofdepositie (RIVM, modelberekening per km², mol N per hectare per jaar). De laagnaam draagt het jaar.
    id: 'nitrogen', source: 'rivmdepositie', region: NETHERLANDS, opacity: 0.65,
    wms: { url: 'https://data.rivm.nl/geo/gcn/wms', layer: 'depo_NTOT_2025' },
    // Klassen en kleuren van de RIVM-kaart (< 1000, 1000–1500 … ≥ 3500), in de volgorde van layers.nitrogen.legend.
    legend: ['#fff7bc', '#fee391', '#fec44f', '#fe9929', '#ec7014', '#cc4c02', '#8c2d04'],
    read: (p, l) => {
      const key = Object.keys(p).find((k) => k.startsWith('depo_NTOT'));
      const value = key ? Number(p[key]) : Number.NaN;
      // Buiten de kaart geeft de dienst 0 of een negatieve "geen waarde".
      return Number.isFinite(value) && value > 0 ? `${formatNumber(value, 0, l.locale)} ${l.nitrogenUnit} (${key!.slice(-4)})` : null;
    },
  },
];

/** De lagen die op deze plek bestaan. */
export const overlaysAt = (lat: number, lon: number) => OVERLAYS.filter((o) => !o.region || insideBox(lat, lon, o.region));

const HALF = 20037508.342789244;
/** Een kleine GetFeatureInfo rond één punt: 101 × 101 pixels op het huidige zoomniveau, met het punt in het midden. */
export function featureInfoUrl(wms: { url: string; layer: string }, lat: number, lon: number, zoom: number) {
  const x = (lon * HALF) / 180;
  const y = (Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) * HALF) / Math.PI;
  const half = 50 * ((2 * HALF) / (256 * 2 ** zoom));
  const params = new URLSearchParams({
    service: 'WMS', version: '1.3.0', request: 'GetFeatureInfo', crs: 'EPSG:3857',
    bbox: [x - half, y - half, x + half, y + half].map((v) => v.toFixed(2)).join(','),
    width: '101', height: '101', i: '50', j: '50', info_format: 'application/json', feature_count: '3',
    layers: wms.layer, query_layers: wms.layer,
  });
  return `${wms.url}?${params}`;
}

/** Wat de bron over een punt zegt, of null als het punt niets heeft. */
export function readFeatures(overlay: Overlay, json: { features?: { properties?: Properties }[] }, labels: ReadLabels): string | null {
  if (!overlay.read) return null;
  const lines = (json.features ?? []).map((f) => overlay.read!(f.properties ?? {}, labels)).filter((l): l is string => !!l);
  return lines.length ? [...new Set(lines)].join('\n') : null;
}
