// Gemeten luchtkwaliteit bij een meetstation van Luchtmeetnet (RIVM en partners): welk station, welke weken, en van
// uurwaarden naar daggemiddelden. Pure functies; het ophalen staat in src/data/live/luchtmeetnet.ts.
import { addDays, toTime } from './dates';
import { distanceToArea, type Polygon } from './geo';

export type Formula = 'NO2' | 'PM25' | 'NH3';
export type Station = {
  number: string; name: string; type: string; organisation?: string; lat: number; lon: number; components: Formula[];
};
export type Hourly = { timestamp_measured_start: string; value: number | null };

/** Een station verder dan dit buiten het gebied zegt te weinig over de plek. */
export const AIR_STATION_MAX_KM = 25;
/**
 * Alleen achtergrondstations, landelijk vóór stedelijk. Verkeers- en industriestations meten de lucht naast een bron;
 * "Other" is gemengd (havens, industrieterreinen) en telt daarom ook niet.
 */
const BACKGROUND = ['Regional', 'Municipal'];
/** Een dag telt alleen met genoeg uren (75 %, de gebruikelijke eis voor een daggemiddelde). */
export const MIN_HOURS = 18;

/**
 * Het dichtstbijzijnde landelijke achtergrondstation dat de stof meet, anders het dichtstbijzijnde stedelijke; met de
 * afstand buiten het gebied (0 = erin).
 */
export function nearestStation(stations: Station[], polygons: Polygon[], formula: Formula, maxKm = AIR_STATION_MAX_KM) {
  for (const type of BACKGROUND) {
    let best: { station: Station; km: number } | null = null;
    for (const station of stations) {
      if (station.type !== type || !station.components.includes(formula)) continue;
      const km = distanceToArea(polygons, station.lat, station.lon);
      if (km <= maxKm && (!best || km < best.km)) best = { station, km };
    }
    if (best) return best;
  }
  return null;
}

/**
 * Hele kalenderweken (maandag tot maandag, UTC) die de laatste `days` dagen tot en met vandaag dekken. De API geeft
 * hoogstens 7 dagen per aanvraag; vaste weken kunnen bewaard en gedeeld worden.
 */
export function weekBlocks(today: string, days = 31) {
  const monday = (date: string) => addDays(date, -((new Date(toTime(date)).getUTCDay() + 6) % 7));
  const blocks: { from: string; to: string; current: boolean }[] = [];
  for (let from = monday(addDays(today, -days)); from <= today; from = addDays(from, 7)) {
    blocks.push({ from, to: addDays(from, 7), current: addDays(from, 7) > today });
  }
  return blocks;
}

const localDate = (() => {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' });
  return (iso: string) => format.format(new Date(iso));
})();

/**
 * Daggemiddelden in Nederlandse tijd. Dubbele uren (de weken overlappen een uur) tellen één keer; lege en negatieve
 * uurwaarden tellen niet mee; een dag met minder dan `MIN_HOURS` uren valt weg.
 */
export function dailyMeans(hours: Hourly[], minHours = MIN_HOURS) {
  const seen = new Set<string>();
  const days = new Map<string, number[]>();
  for (const h of hours) {
    if (h.value === null || !Number.isFinite(h.value) || h.value < 0 || seen.has(h.timestamp_measured_start)) continue;
    seen.add(h.timestamp_measured_start);
    const day = localDate(h.timestamp_measured_start);
    const values = days.get(day);
    if (values) values.push(h.value);
    else days.set(day, [h.value]);
  }
  return [...days]
    .filter(([, values]) => values.length >= minHours)
    .map(([observed_at, values]) => ({ observed_at, value: values.reduce((a, b) => a + b, 0) / values.length }))
    .sort((a, b) => a.observed_at.localeCompare(b.observed_at));
}
