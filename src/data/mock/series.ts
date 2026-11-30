// Gesimuleerde meetreeksen vanaf 2016: seizoen, een lichte trend, samenhang tussen de variabelen
// (regen vult het grondwater, droogte verlaagt de bodemvochtigheid), ruis, gaten en uitschieters.
//
// Alles wordt van het begin af op volgorde berekend, zodat een waarde uit het verleden nooit verandert
// als er een dag bij komt. GEEN echte metingen.
import { addDays, dayOfYear, daysBetween, monthOf } from '../../../shared/dates';
import type { AreaType, Measure, Point, VariableId } from '../types';
import { PROFILES } from '../variables';
import { measureEffect } from './measures';
import { seeded } from './random';

export const START = '2016-01-01';

export type AreaSeed = { slug: string; type: AreaType; latitude: number };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** +1 op `peak` (dag van het jaar), −1 een half jaar later. */
const season = (day: number, peak: number) => Math.cos((2 * Math.PI * (day - peak)) / 365.25);

/** Kalender en weer zijn landelijk: alle gebieden delen dezelfde buien en warme weken. */
function nationalWeather(until: string) {
  const random = seeded('weather');
  const days = daysBetween(START, until) + 1;
  const temperature: number[] = [];
  const rain: number[] = [];
  const dates: string[] = [];
  const day: number[] = []; // dag van het jaar
  const month: number[] = [];
  let anomaly = 0;
  let wet = 0;
  for (let i = 0; i < days; i++) {
    const date = addDays(START, i);
    dates.push(date);
    day.push(dayOfYear(date));
    month.push(monthOf(date));
    const years = i / 365.25;
    anomaly = 0.78 * anomaly + 1.7 * random.normal();
    temperature.push(10.8 + 7.4 * season(day[i], 202) + 0.05 * years + anomaly);
    // Natte en droge perioden: kans op regen hangt af van hoe nat de afgelopen dagen waren.
    wet = random.next() < (wet ? 0.66 : 0.34) ? 1 : 0;
    const dryYear = ['2018', '2019', '2022'].includes(date.slice(0, 4)) && month[i] >= 5 && month[i] <= 8 ? 0.45 : 1;
    rain.push(wet ? -Math.log(1 - random.next()) * 4.4 * dryYear * (1 + 0.12 * season(day[i], 300)) : 0);
  }
  return { dates, day, month, temperature, rain };
}

let weatherCache: { until: string; data: ReturnType<typeof nationalWeather> } | undefined;
const weather = (until: string) => {
  if (weatherCache?.until !== until) weatherCache = { until, data: nationalWeather(until) };
  return weatherCache.data;
};

/** Verdamping per dag (mm), ruwe benadering uit temperatuur en seizoen. */
const evaporation = (temperature: number, day: number) => Math.max(0.15, 1.55 + 1.35 * season(day, 172) + 0.05 * (temperature - 11));

/** Alle dagreeksen van één gebied; maandwaarden worden hieruit afgeleid. */
export function simulate(area: AreaSeed, measures: Measure[], until: string): Record<VariableId, Point[]> {
  const profile = PROFILES[area.type];
  const base = seeded(`area:${area.slug}`);
  // Elk gebied heeft zijn eigen toestand en richting; sommige doen het beter dan andere.
  const condition = base.between(-1.35, 0.55);
  const direction = base.between(-1, 1);
  const warmth = (52.1 - area.latitude) * 0.55 + base.between(-0.3, 0.3);
  const wetness = base.between(0.88, 1.12);
  const nitrogenStart = profile.nitrogen * base.between(1.25, 1.9) - 0.35 * profile.nitrogen * condition;

  const { dates, day, month: months, temperature, rain } = weather(until);
  const noise = (name: string) => seeded(`${area.slug}:${name}`);
  const r = {
    temperature: noise('temperature'), rain: noise('rain'), ground: noise('ground'), moisture: noise('moisture'),
    ph: noise('ph'), gaps: noise('gaps'), spikes: noise('spikes'), month: noise('month'),
  };

  const out = Object.fromEntries(
    ['speciesCount', 'birdIndex', 'observations', 'groundwater', 'waterNitrate', 'waterOxygen', 'soilPh', 'soilMoisture',
      'soilTemperature', 'nitrogen', 'temperature', 'precipitation', 'droughtDeficit'].map((id) => [id, [] as Point[]]),
  ) as Record<VariableId, Point[]>;

  /** Voegt een dagwaarde toe; met een kleine kans ontbreekt ze of is het een verdachte uitschieter. */
  const add = (id: VariableId, date: string, value: number, spike = 0) => {
    const gap = r.gaps.next();
    const odd = r.spikes.next();
    const direction = r.spikes.next() < 0.5 ? -1 : 1;
    if (spike && gap < 0.006) return;
    const outlier = spike && odd < 0.0015;
    out[id].push({ observed_at: date, value: outlier ? value + direction * spike : value, status: outlier ? 'suspect' : 'ok' });
  };

  let deficit = 0;
  let storage = 0;
  let soil = (profile.moisture[0] + profile.moisture[1]) / 2;
  let soilTemp = 8;
  let ph = (profile.ph[0] + profile.ph[1]) / 2 + 0.9 * (condition - 0.15);
  let lastMonth = '';

  for (let i = 0; i < temperature.length; i++) {
    const date = dates[i];
    const years = i / 365.25;
    const t = temperature[i] + warmth + 0.4 * r.temperature.normal();
    const p = Math.max(0, rain[i] * wetness * (1 + 0.25 * r.rain.normal()));
    const e = evaporation(t, day[i]);

    // Neerslagtekort telt vanaf 1 april, zoals in het groeiseizoen gebruikelijk is.
    const m = months[i];
    deficit = m >= 4 && m <= 9 ? Math.max(0, deficit + e - p) : Math.max(0, deficit * 0.97 - p * 0.5);

    storage = 0.992 * storage + (p - e * 0.95) / 450;
    const ground = clamp(
      profile.groundwater * (1.28 - 0.48 * condition) - 0.18 * profile.groundwater * Math.tanh(storage * 3)
      - (0.022 * direction * profile.groundwater) * years - measureEffect.groundwater(measures, date)
      + 0.012 * r.ground.normal(),
      0.02, 8,
    );

    const target = profile.moisture[0] + (profile.moisture[1] - profile.moisture[0]) * clamp(0.62 + 0.14 * condition - deficit / 260 + storage * 0.4, -0.25, 1.1);
    soil = clamp(0.86 * soil + 0.14 * target + 1.6 * Math.min(p, 12) / 6 - 0.35, 2, 98);

    soilTemp = 0.92 * soilTemp + 0.08 * t;
    ph += -0.00004 * (1 - direction) + 0.004 * r.ph.normal() + 0.01 * ((profile.ph[0] + profile.ph[1]) / 2 + 0.9 * (condition - 0.15) - ph - 0.01 * years);

    add('temperature', date, t, 14);
    add('precipitation', date, p);
    add('droughtDeficit', date, deficit);
    add('groundwater', date, ground, 0.9);
    add('soilMoisture', date, clamp(soil + 1.2 * r.moisture.normal(), 1, 99), 30);
    add('soilTemperature', date, soilTemp + 0.2 * r.ph.normal());
    add('soilPh', date, ph + measureEffect.ph(measures, date), 1.2);

    // Maandwaarden op de eerste van de maand, over een afgeronde maand.
    if (date.slice(0, 7) === lastMonth || date.slice(8) !== '01') continue;
    lastMonth = date.slice(0, 7);
    if (i + 31 >= dates.length) continue;
    const spring = season(day[i], 140);
    const noiseValue = () => r.month.normal();
    const nitrogen = Math.max(2, nitrogenStart * (1 - 0.011 * years * (1 + 0.8 * direction)) - measureEffect.nitrogen(measures, date)
      + 0.9 * season(day[i], 110) + 0.45 * noiseValue());
    const species = Math.max(5, Math.round(
      profile.species * (0.84 + 0.32 * condition) * (1 + 0.022 * direction * years) * (1 + 0.28 * spring)
      + measureEffect.species(measures, date) + 5 * noiseValue(),
    ));
    const birds = Math.max(20, 100 + 5.5 * direction * years + 26 * (condition - 0.2) * Math.min(1, years / 3) + 3.5 * noiseValue());
    const nitrate = Math.max(0.2, 5.2 - 5 * condition - 0.12 * direction * years + 1.3 * season(day[i], 30) + 0.5 * noiseValue());
    const oxygen = clamp(8.2 + 2 * condition - 1.4 * season(day[i], 205) + 0.35 * noiseValue(), 1, 14);
    const push = (id: VariableId, value: number, suspect = false) => out[id].push({ observed_at: date, value, status: suspect ? 'suspect' : 'ok' });
    push('nitrogen', nitrogen);
    push('speciesCount', species);
    push('observations', Math.max(0, Math.round(species * (5 + 3.5 * spring) * (1 + 0.05 * years) + 25 * noiseValue())));
    push('birdIndex', birds);
    const spike = r.month.next() < 0.02;
    push('waterNitrate', spike ? nitrate + 11 : nitrate, spike);
    push('waterOxygen', oxygen);
  }
  return out;
}
