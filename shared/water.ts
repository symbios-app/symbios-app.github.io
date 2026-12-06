// Oppervlaktewater bij een meetpunt van Rijkswaterstaat: welk meetpunt, en de laatste meting uit het antwoord van de
// DD-API 2.0 (OphalenLaatsteWaarnemingen). Pure functies voor de Worker en de site; zie docs/decisions/028-meer-gegevens.md.
import { FRESH_DAYS } from './fresh';
import { distanceToArea, type Polygon } from './geo';

/** Watertemperatuur, waterstand (cm t.o.v. NAP) en troebelheid. */
export const WATER_MEASURES = ['T', 'WATHTE', 'TROEBHD'] as const;
export type WaterMeasure = (typeof WATER_MEASURES)[number];

/** Een meetpunt uit public/data/rws-meetpunten.json (scripts/rws-meetpunten.mjs): per grootheid het meetapparaat. */
export type WaterPoint = {
  code: string; name: string; lat: number; lon: number;
  measures: Partial<Record<WaterMeasure, { apparatus: string; unit: string }>>;
};

export type WaterReading = {
  measure: WaterMeasure; value: number; unit: string; source: 'Rijkswaterstaat'; observed_at: string;
  resolution_m: null; confidence_tier: 2; status: 'ok' | 'suspect';
};

/** Verder dan dit buiten het gebied zegt een meetpunt in een groot water te weinig over de plek. */
export const WATER_POINT_MAX_KM = 10;

/** Onze eenheden: dezelfde als in de site; RWS schrijft "oC". Troebelheid in FNU of NTU blijft zoals hij is. */
const UNIT: Record<string, string> = { oC: '°C', cm: 'cm NAP' };
/** Daarbuiten is een meting onmogelijk en dus verdacht. */
const PLAUSIBLE: Record<WaterMeasure, [number, number]> = { T: [-3, 40], WATHTE: [-1000, 1500], TROEBHD: [0, 4000] };
/** RWS gebruikt dit getal voor "geen waarde" (ook bij de bemonsteringshoogte). */
const MISSING = -999999999;

/** Per grootheid het dichtstbijzijnde meetpunt dat hem meet, met de afstand buiten het gebied (0 = erin). */
export function nearestWaterPoints(points: WaterPoint[], polygons: Polygon[], maxKm = WATER_POINT_MAX_KM) {
  const out: Partial<Record<WaterMeasure, { point: WaterPoint; km: number }>> = {};
  const distance = new Map<string, number>();
  for (const measure of WATER_MEASURES) {
    for (const point of points) {
      if (!point.measures[measure]) continue;
      const km = distance.get(point.code) ?? distanceToArea(polygons, point.lat, point.lon);
      distance.set(point.code, km);
      const best = out[measure];
      if (km <= maxKm && (!best || km < best.km)) out[measure] = { point, km };
    }
  }
  return out;
}

/** De aanvraag voor één meetpunt: alleen de reeksen van de apparaten uit de lijst, zodat het antwoord klein blijft. */
export function latestRequest(point: WaterPoint) {
  return {
    LocatieLijst: [{ Code: point.code }],
    AquoPlusWaarnemingMetadataLijst: WATER_MEASURES.flatMap((measure) => {
      const m = point.measures[measure];
      return m ? [{ AquoMetadata: { Compartiment: { Code: 'OW' }, Grootheid: { Code: measure }, MeetApparaat: { Code: m.apparatus } } }] : [];
    }),
  };
}

type Answer = {
  WaarnemingenLijst?: {
    Locatie?: { Code?: string };
    AquoMetadata?: { Grootheid?: { Code?: string }; Eenheid?: { Code?: string }; MeetApparaat?: { Code?: string }; ProcesType?: string; Hoedanigheid?: { Code?: string } };
    MetingenLijst?: { Tijdstip?: string; Meetwaarde?: { Waarde_Numeriek?: number }; WaarnemingMetadata?: { Bemonsteringshoogte?: string | number; Kwaliteitswaardecode?: string } }[];
  }[];
};

/**
 * De laatste meting per grootheid. Het antwoord bevat per reeks de laatste waarde, ook van reeksen die al jaren stil
 * liggen; alleen een meting van hoogstens een week oud telt. Meet hetzelfde apparaat op meer diepten, dan de ondiepste.
 */
export function latestReadings(json: Answer, point: WaterPoint, now: number): WaterReading[] {
  const since = now - FRESH_DAYS * 86_400_000;
  const best = new Map<WaterMeasure, { reading: WaterReading; depth: number; at: number }>();
  for (const series of json.WaarnemingenLijst ?? []) {
    const meta = series.AquoMetadata;
    const measure = meta?.Grootheid?.Code as WaterMeasure;
    const wanted = point.measures[measure];
    if (!wanted || series.Locatie?.Code !== point.code || meta?.ProcesType !== 'meting') continue;
    if (meta.MeetApparaat?.Code !== wanted.apparatus || meta.Eenheid?.Code !== wanted.unit) continue;
    if (measure === 'WATHTE' && meta.Hoedanigheid?.Code !== 'NAP') continue;
    const last = series.MetingenLijst?.[0];
    const value = last?.Meetwaarde?.Waarde_Numeriek;
    const at = Date.parse(last?.Tijdstip ?? '');
    // Kwaliteitscode 00 is een gewone meting; andere codes (hiaat, afgekeurd) niet tonen.
    if (typeof value !== 'number' || !Number.isFinite(value) || value === MISSING || !(at >= since && at <= now + 3_600_000)) continue;
    if ((last?.WaarnemingMetadata?.Kwaliteitswaardecode ?? '00') !== '00') continue;
    const height = Number(last?.WaarnemingMetadata?.Bemonsteringshoogte);
    const depth = Number.isFinite(height) && height !== MISSING ? Math.abs(height) : 0;
    const old = best.get(measure);
    if (old && (old.depth < depth || (old.depth === depth && old.at >= at))) continue;
    const [low, high] = PLAUSIBLE[measure];
    best.set(measure, {
      depth, at,
      reading: {
        measure, value, unit: UNIT[wanted.unit] ?? wanted.unit, source: 'Rijkswaterstaat', observed_at: new Date(at).toISOString(),
        resolution_m: null, confidence_tier: 2, status: value >= low && value <= high ? 'ok' : 'suspect',
      },
    });
  }
  return WATER_MEASURES.flatMap((m) => { const b = best.get(m); return b ? [b.reading] : []; });
}
