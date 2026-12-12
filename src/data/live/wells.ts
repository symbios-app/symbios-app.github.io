// Peilbuizen overal waar een open bron ze heeft: de BRO (Nederland), Hub'Eau (Frankrijk) en de USGS (VS). Elke reeks
// is de diepte van het grondwater onder maaiveld in meter, in alle drie dezelfde betekenis (docs/decisions/031).
import { addDays, localToday } from '../../../shared/dates';
import { contains, distanceToArea, type Bbox } from '../../../shared/geo';
import { FRANCE, NETHERLANDS, USA, overlapsAny } from '../../../shared/region';
import { STATION_MAX_KM } from '../../../shared/score';
import { feetToMetres } from '../../../shared/units';
import type { Area, Point, Well, WellSource } from '../types';
import { broWellsIn, loadBroSeries } from './bro';
import { DAY, cached, getJson } from './http';

const HUBEAU = 'https://hubeau.eaufrance.fr/api/v1/niveaux_nappes';
const USGS = 'https://api.waterdata.usgs.gov/ogcapi/v1/collections';

/** Waar elke bron putten kan hebben. */
export const WELL_REGIONS: Record<WellSource, Bbox[]> = { bro: [NETHERLANDS], hubeau: FRANCE, usgs: USA };

/** De bronnen die hier putten kunnen hebben (meestal één). */
export const wellSourcesFor = (bbox: Bbox) => (Object.keys(WELL_REGIONS) as WellSource[]).filter((s) => overlapsAny(bbox, WELL_REGIONS[s]));

/** Per dag het gemiddelde, oplopend. */
function perDay(values: [string, number][], from: string): Point[] {
  const days = new Map<string, { sum: number; n: number }>();
  for (const [date, value] of values) {
    if (date < from || !Number.isFinite(value)) continue;
    const day = days.get(date) ?? { sum: 0, n: 0 };
    day.sum += value;
    day.n++;
    days.set(date, day);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([observed_at, { sum, n }]) => ({ observed_at, value: +(sum / n).toFixed(3) }));
}

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Hub'Eau-stations naar putten; alleen met een reeks (meer dan één meting). */
export function parseHubeauStations(rows: any[]): Well[] {
  return rows.flatMap((r) => (r?.code_bss && r.date_debut_mesure && r.date_fin_mesure && (r.nb_mesures_piezo ?? 0) > 1
    && typeof r.x === 'number' && typeof r.y === 'number'
    ? [{
      id: String(r.code_bss), gld: String(r.code_bss), lat: r.y, lon: r.x, km: 0, source: 'hubeau' as const,
      first: String(r.date_debut_mesure).slice(0, 10), last: String(r.date_fin_mesure).slice(0, 10),
    }]
    : []));
}

/** Hub'Eau-chroniques: `profondeur_nappe` is al de diepte onder maaiveld (m); een meting als "Incorrecte" valt weg. */
export const parseHubeauSeries = (rows: any[], from: string): Point[] => perDay(rows
  .filter((r) => r?.date_mesure && typeof r.profondeur_nappe === 'number' && r.qualification !== 'Incorrecte')
  .map((r) => [String(r.date_mesure).slice(0, 10), r.profondeur_nappe]), from);

/** USGS-tijdreeksen (daggemiddelde diepte onder maaiveld, parameter 72019) naar putten; per put de nieuwste reeks. */
export function parseUsgsWells(features: any[]): Well[] {
  const best = new Map<string, Well>();
  for (const f of features) {
    const p = f?.properties;
    const [lon, lat] = f?.geometry?.type === 'Point' ? f.geometry.coordinates : [];
    if (!p?.id || !p.monitoring_location_id || !p.begin || !p.end || typeof lat !== 'number' || typeof lon !== 'number') continue;
    const well: Well = {
      id: String(p.monitoring_location_id).replace(/^USGS-/, ''), gld: String(p.id), lat, lon, km: 0, source: 'usgs',
      first: String(p.begin).slice(0, 10), last: String(p.end).slice(0, 10),
    };
    const current = best.get(well.id);
    if (!current || well.last > current.last) best.set(well.id, well);
  }
  return [...best.values()];
}

/** USGS-dagwaarden (voet onder maaiveld, als tekst) naar meter. */
export const parseUsgsSeries = (features: any[], from: string): Point[] => perDay(features
  .filter((f) => f?.properties?.time && f.properties.value != null && f.properties.value !== '')
  .map((f) => [String(f.properties.time).slice(0, 10), feetToMetres(Number(f.properties.value))]), from);
/* eslint-enable @typescript-eslint/no-explicit-any */

const bboxParam = ([[s, w], [n, e]]: Bbox) => [w, s, e, n].map((v) => v.toFixed(4)).join(',');

const FINDERS: Record<WellSource, (box: Bbox) => Promise<Well[]>> = {
  bro: broWellsIn,
  hubeau: async (box) => parseHubeauStations((await getJson('hubeau', `${HUBEAU}/stations?bbox=${bboxParam(box)}&size=500&format=json`
    + '&fields=code_bss,x,y,date_debut_mesure,date_fin_mesure,nb_mesures_piezo')).data ?? []),
  usgs: async (box) => parseUsgsWells((await getJson('usgs', `${USGS}/time-series-metadata/items?bbox=${bboxParam(box)}`
    + '&parameter_code=72019&statistic_id=00003&limit=500&properties=id,monitoring_location_id,begin,end&f=json')).features ?? []),
};

/** Eerst de reeksen met een meting in de afgelopen week, dan de laatste 3 maanden, dan het laatste jaar; daarbinnen de langste. */
export function rankWells(wells: Well[], today: string) {
  const week = addDays(today, -7);
  const month3 = addDays(today, -92);
  const year = addDays(today, -365);
  const score = (w: Well) => (w.last >= week ? 3 : w.last >= month3 ? 2 : w.last >= year ? 1 : 0);
  return [...wells].sort((a, b) => score(b) - score(a) || a.first.localeCompare(b.first) || b.last.localeCompare(a.last));
}

const grow = ([[s, w], [n, e]]: Bbox, by: number): Bbox => [[s - by, w - by], [n + by, e + by]];

export type Wells = {
  wells: Well[];
  /** true: er ligt geen put in het gebied; dit zijn putten er vlakbij. */
  nearby: boolean;
  /** true: hier heeft geen van de bronnen putten (buiten Nederland, Frankrijk en de VS). */
  abroad?: boolean;
};

export const WELLS_KEY = 'putten3';

export function loadWells(area: Area, today: string): Promise<Wells> {
  const sources = wellSourcesFor(area.bbox);
  // Waar geen bron putten heeft, ook niets vragen.
  if (!sources.length) return Promise.resolve({ wells: [], nearby: false, abroad: true });
  return cached(`${WELLS_KEY}:${area.ref}`, 7 * DAY, async () => {
    // Eerst binnen het gebied, anders tot ongeveer 3 km eromheen.
    for (const margin of [0, 0.03]) {
      const box = grow(area.bbox, margin);
      const joined = (await Promise.all(sources.map((s) => FINDERS[s](box)))).flat();
      const found = margin ? joined : joined.filter((x) => contains(area.polygons, x.lat, x.lon));
      if (!found.length) continue;
      const measured = found.map((w) => ({ ...w, km: +distanceToArea(area.polygons, w.lat, w.lon).toFixed(2) }));
      // Putten die dichtbij genoeg zijn voor de score eerst; daarbinnen de volgorde van rankWells.
      const ranked = rankWells(measured, today).sort((a, b) => Number(a.km > STATION_MAX_KM) - Number(b.km > STATION_MAX_KM));
      return { wells: ranked.slice(0, 12), nearby: margin > 0 };
    }
    return { wells: [], nearby: false };
  });
}

/** Hoeveel putten hoogstens meetellen in de score (elk een eigen aanvraag). */
export const MEMBER_WELLS = 5;

/** De putten die voor de score meetellen: in het gebied of hoogstens 500 m erbuiten, de beste eerst. */
export const scoreWells = (wells: Well[]) => wells.filter((w) => w.km <= STATION_MAX_KM).slice(0, MEMBER_WELLS);

/** Cachesleutel van de reeks van een put; de BRO houdt de oude sleutel. */
export const seriesKey = (well: Pick<Well, 'gld' | 'source'>) => (!well.source || well.source === 'bro' ? `reeks:${well.gld}` : `reeks:${well.source}:${well.gld}`);

const LOADERS: Record<WellSource, (well: Well, from: string) => Promise<Point[]>> = {
  bro: loadBroSeries,
  hubeau: async (well, from) => parseHubeauSeries((await getJson('hubeau', `${HUBEAU}/chroniques?code_bss=${encodeURIComponent(well.gld)}`
    + `&date_debut_mesure=${from}&size=20000&format=json&fields=date_mesure,profondeur_nappe,qualification`, { timeout: 90_000 })).data ?? [], from),
  usgs: async (well, from) => parseUsgsSeries((await getJson('usgs', `${USGS}/daily/items?time_series_id=${encodeURIComponent(well.gld)}`
    + `&datetime=${from}/..&sortby=time&properties=time,value&skipGeometry=true&limit=20000&f=json`, { timeout: 90_000 })).features ?? [], from),
};

/**
 * Hoe lang een reeks bewaard blijft. Een put die de afgelopen week nog mat: een dag. Een put die al langer niets meldt
 * verandert pas als de putlijst (zelf een week bewaard) een nieuwere laatste meting noemt; die datum zit in de sleutel.
 */
export const seriesTtl = (last: string, today: string) => (last >= addDays(today, -7) ? DAY : 30 * DAY);

export function loadWellSeries(well: Well, from: string): Promise<Point[]> {
  return cached(`${seriesKey(well)}:${well.last}`, seriesTtl(well.last, localToday()), () => LOADERS[well.source ?? 'bro'](well, from));
}
