// De toestandsscore: eenvoudig en na te rekenen. Indicatief, niet wetenschappelijk gevalideerd.
// Twee soorten maatstaven:
//   norm      – het gemiddelde over het venster tegen een gepubliceerde advies- of kritische waarde, passend
//               bij de lengte van het venster (zie referenceFor);
//   baseline  – het venster tegen hetzelfde venster op dezelfde plek in eerdere jaren.
import { addDays, addYears } from './dates';
import { seasonMonth } from './region';

export type Reference = { max: number };
export type Dated = { observed_at: string; value: number; status?: 'ok' | 'suspect' };
export type Trend = 'up' | 'down' | 'flat';
export type ScoreTheme = 'water' | 'soil' | 'climate' | 'air';

/**
 * Waar een reeks vandaan komt ten opzichte van het gebied. km = afstand tot de rand (0 = erin);
 * null als de bron het niet meldt. points = aantal modelpunten waarover gemiddeld is.
 */
export type Placement = { kind: 'grid' | 'station'; km: number | null; points?: number };

/** Een meetpunt (peilbuis) telt tot 500 m buiten het gebied mee. */
export const STATION_MAX_KM = 0.5;

/**
 * Dichtbij genoeg om iets over het gebied te zeggen? Een meetpunt hoogstens 500 m erbuiten; een modelcel
 * hoogstens één cel ervan af (dan dekt de cel het gebied of grenst eraan). Onbekend telt mee.
 */
export function closeEnough(where: Placement | undefined, resolution_m: number | null) {
  if (!where || where.km === null) return true;
  return where.kind === 'station' ? where.km <= STATION_MAX_KM : where.km <= (resolution_m ?? 10_000) / 1000;
}

/**
 * Score tegen een advieswaarde, in veelvouden ervan: schone lucht 100, precies op het advies 70 (grens van
 * 'goed'), twee keer het advies 45 (grens van 'slecht'), vier keer het advies 0. Daartussen lineair.
 * Boven het advies is de score dus nooit meer 'goed'. Voor NO₂ vallen 2× en 4× samen met de WHO-tussendoelen
 * 20 en 40 µg/m³ (ook de EU-grenswaarden voor 2030 en nu); voor PM2,5 is 2× de EU-grenswaarde voor 2030.
 */
export const NORM_STEPS: [ratio: number, score: number][] = [[0, 100], [1, 70], [2, 45], [4, 0]];

export function valueScore(value: number, ref: Reference) {
  const ratio = Math.max(0, value) / ref.max;
  for (let i = 1; i < NORM_STEPS.length; i++) {
    const [r0, s0] = NORM_STEPS[i - 1];
    const [r1, s1] = NORM_STEPS[i];
    if (ratio <= r1) return s0 + ((ratio - r0) / (r1 - r0)) * (s1 - s0);
  }
  return 0;
}

export const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

export function windowMean(points: Dated[], after: string, until: string) {
  return mean(points.filter((p) => p.status !== 'suspect' && p.observed_at > after && p.observed_at <= until).map((p) => p.value));
}

export function trendOf(now: number | null, before: number | null, margin = 2): Trend | null {
  if (now === null || before === null) return null;
  return now - before > margin ? 'up' : before - now > margin ? 'down' : 'flat';
}

/** Over welke periode de score gaat; het venster eindigt bij de nieuwste meting van elke bron. */
export type ScoreWindow = 'day' | 'week' | 'month' | 'year';
export const SCORE_WINDOWS: ScoreWindow[] = ['day', 'week', 'month', 'year'];
export const WINDOW_DAYS: Record<ScoreWindow, number> = { day: 1, week: 7, month: 30, year: 365 };
/**
 * Hoe ver (dagen) de nieuwste meting achter mag liggen op `until` (de laatste volle dag, gisteren).
 * Altijd binnen een week; voor een dagscore de laatste dag (een dag speling voor bronnen die later binnenkomen).
 */
export const MAX_LAG: Record<ScoreWindow, number> = { day: 1, week: 6, month: 6, year: 6 };

export type Summary = 'mean' | 'max' | 'last';

export type Indicator = {
  id: string;
  theme: ScoreTheme;
  variable: string;
  /** Hoe een jaar wordt samengevat; kortere vensters middelen (of nemen bij 'max' de laatste waarde). */
  summary: 'mean' | 'max';
  /** Weinig metingen (bv. peilbuizen met de hand): één meting per kort venster, vier maanden per jaar. */
  sparse?: boolean;
  /** Alleen zinvol in deze maanden (bv. neerslagtekort: groeiseizoen); een jaarvenster telt altijd. */
  season?: [from: number, to: number];
  /** Hoe ver (dagen) de nieuwste meting achter mag liggen, als dat langer is dan MAX_LAG (traag veranderend). */
  maxLag?: number;
  /** Waar de punten staan als dat niet de variabele zelf is (een meetstation naast het model). */
  input?: string;
  /** Een aanvulling: zonder gegevens valt hij weg zonder melding (meetstations). */
  optional?: boolean;
} & (
  | {
    method: 'norm';
    /** Jaargrens. */
    reference: Reference;
    /** Een grens voor een korter gemiddelde (WHO: 24 uur); daartussen wordt geschaald, zie referenceFor. */
    short?: { days: number; max: number };
  }
  | {
    method: 'baseline';
    worse: 'higher' | 'lower';
    /** Kleinste spreiding waarmee gerekend wordt, in de eenheid van de reeks (anders lijkt een klein verschil enorm). */
    minSpread: number;
  }
);

export const INDICATORS: Indicator[] = [
  // Kritisch niveau voor ammoniak voor hogere planten: 3 µg/m³ jaargemiddeld (UNECE, 2007). Ammoniak schaadt
  // natuur door ophoping (stikstofdepositie); daarom geldt dit niveau voor elk venster, als "zo hoog op jaarbasis".
  { id: 'ammonia', theme: 'air', variable: 'ammonia', summary: 'mean', method: 'norm', reference: { max: 3 } },
  // WHO-advieswaarden 2021 (gezondheid van mensen): jaargemiddeld NO₂ 10 en PM2,5 5 µg/m³, 24-uursgemiddeld 25 en 15.
  { id: 'nitrogenDioxide', theme: 'air', variable: 'nitrogenDioxide', summary: 'mean', method: 'norm', reference: { max: 10 }, short: { days: 1, max: 25 } },
  { id: 'pm25', theme: 'air', variable: 'pm25', summary: 'mean', method: 'norm', reference: { max: 5 }, short: { days: 1, max: 15 } },
  // Gemeten bij het dichtstbijzijnde luchtmeetstation tot 25 km (Luchtmeetnet in Nederland, OpenAQ elders), naast het
  // model en tegen dezelfde grenzen. Alleen de laatste weken, dus niet voor een jaar; geen station: geen melding.
  { id: 'ammoniaStation', theme: 'air', variable: 'ammonia', input: 'ammonia@station', optional: true, summary: 'mean', method: 'norm', reference: { max: 3 } },
  {
    id: 'nitrogenDioxideStation', theme: 'air', variable: 'nitrogenDioxide', input: 'nitrogenDioxide@station', optional: true,
    summary: 'mean', method: 'norm', reference: { max: 10 }, short: { days: 1, max: 25 },
  },
  { id: 'pm25Station', theme: 'air', variable: 'pm25', input: 'pm25@station', optional: true, summary: 'mean', method: 'norm', reference: { max: 5 }, short: { days: 1, max: 15 } },
  // Grondwater in m onder maaiveld (hoger = droger), bodemvocht in volumeprocent, neerslagtekort in mm. Grondwater
  // verandert traag en peilbuismetingen komen vaak weken later binnen: een meting tot drie maanden oud telt nog.
  { id: 'groundwater', theme: 'water', variable: 'groundwater', summary: 'mean', method: 'baseline', worse: 'higher', sparse: true, minSpread: 0.05, maxLag: 92 },
  // Het neerslagoverschot (neerslag min verdamping, mm per dag) vult het grondwater aan, het hele jaar. Zo heeft water
  // overal een score, ook zonder peilbuis in de buurt.
  { id: 'waterBalance', theme: 'water', variable: 'waterBalance', summary: 'mean', method: 'baseline', worse: 'lower', minSpread: 0.3 },
  // Bodemvocht in de wortelzone (28–100 cm, ERA5, volumeprocent): het water waar bomen van leven, overal op aarde. Telt
  // naast de peilbuizen mee, zodat de waterscore op alle grondwatergegevens rust (docs/decisions/031).
  { id: 'deepSoilMoisture', theme: 'water', variable: 'deepSoilMoisture', summary: 'mean', method: 'baseline', worse: 'lower', minSpread: 1 },
  // Afvoer van een echte rivier bij het gebied (GloFAS, m³/s): lage afvoer is droogte in het stroomgebied.
  { id: 'riverDischarge', theme: 'water', variable: 'riverDischarge', summary: 'mean', method: 'baseline', worse: 'lower', minSpread: 1 },
  { id: 'soilMoisture', theme: 'soil', variable: 'soilMoisture', summary: 'mean', method: 'baseline', worse: 'lower', minSpread: 1 },
  // Het neerslagtekort loopt alleen in het groeiseizoen op (april–september) en staat daarbuiten op 0.
  { id: 'droughtDeficit', theme: 'climate', variable: 'droughtDeficit', summary: 'max', method: 'baseline', worse: 'higher', season: [4, 9], minSpread: 10 },
  // Brandgevaar (FWI) tegen de EFFIS-klassen: tot 11,2 laag (goed), tot ±21,3 matig, daarboven hoog. Op de
  // normschaal valt 2× (22,4) vrijwel samen met de grens hoog en 4× (44,8) met zeer hoog. Telt het hele jaar, zodat
  // klimaat en weer ook buiten het groeiseizoen een score heeft.
  { id: 'fireRisk', theme: 'climate', variable: 'fireRisk', summary: 'mean', method: 'norm', reference: { max: 11.2 } },
  // Brandhaarden (NASA FIRMS) staan alleen op de kaart, niet in de score (docs/decisions/031).
];

/** De sleutel van de punten van een maatstaf (de variabele, of een meetstation ernaast). */
export const inputOf = (indicator: Indicator) => indicator.input ?? indicator.variable;

/**
 * De advieswaarde die past bij de lengte van het venster. Hoe korter het gemiddelde, hoe hoger de waarden
 * mogen pieken; tussen de 24-uursgrens en de jaargrens wordt machtsmatig geschaald (het middelingstijdmodel
 * van Larsen): grens(T) = jaar × (kort / jaar)^(ln(365/T) / ln(365/kort-dagen)). Zo zakt de score niet
 * alleen omdat een kort venster in de winter valt. Zonder kortere grens geldt de jaargrens.
 */
export function referenceFor(indicator: Indicator, window: ScoreWindow): Reference {
  if (indicator.method !== 'norm') throw new Error('Alleen voor normen');
  const { reference, short } = indicator;
  if (!short || window === 'year') return reference;
  const days = WINDOW_DAYS[window];
  if (days <= short.days) return { max: short.max };
  const power = Math.log(365 / days) / Math.log(365 / short.days);
  return { max: +(reference.max * (short.max / reference.max) ** power).toFixed(1) };
}

export const THEME_WEIGHTS: Record<ScoreTheme, number> = { air: 0.35, water: 0.35, soil: 0.15, climate: 0.15 };
/** Eigen gewichten per thema (Instellingen → Score), elk 0–100; 0 = telt niet mee. Alleen de verhouding telt. */
export type ThemeWeights = Record<ScoreTheme, number>;

/**
 * Hoeveel elke maatstaf meeweegt in de score (samen 1): het gewicht van zijn thema, verdeeld over de thema's die er
 * zijn, en binnen het thema gelijk over de maatstaven (de themascore is hun gemiddelde). Zie `health`. Een thema met
 * gewicht 0 krijgt 0.
 */
export function sharesOf(indicators: { id: string; theme: ScoreTheme }[], weights: ThemeWeights = THEME_WEIGHTS): Map<string, number> {
  const count = new Map<ScoreTheme, number>();
  for (const i of indicators) count.set(i.theme, (count.get(i.theme) ?? 0) + 1);
  const total = [...count.keys()].reduce((a, theme) => a + weights[theme], 0);
  return new Map(indicators.map((i) => [i.id, total ? weights[i.theme] / total / count.get(i.theme)! : 0]));
}

/**
 * Welke grenzen voor de lucht (NO₂ en PM2,5, µg/m³), jaargemiddeld en 24-uursgemiddeld:
 * - `who`: WHO-advieswaarden 2021 (gezondheid van mensen), de standaard;
 * - `eu2030`: Richtlijn (EU) 2024/2881, grenswaarden vanaf 2030;
 * - `eu`: Richtlijn 2008/50/EG, de grenswaarden die nu gelden (geen 24-uursgrens voor deze twee).
 * Ammoniak blijft per plek (shared/ammonia.ts).
 */
export type AirLimits = 'who' | 'eu2030' | 'eu';
export const AIR_LIMITS: Record<AirLimits, Record<'nitrogenDioxide' | 'pm25', { year: number; day?: number }>> = {
  who: { nitrogenDioxide: { year: 10, day: 25 }, pm25: { year: 5, day: 15 } },
  eu2030: { nitrogenDioxide: { year: 20, day: 50 }, pm25: { year: 10, day: 25 } },
  eu: { nitrogenDioxide: { year: 40 }, pm25: { year: 25 } },
};

/** De maatstaf met de gekozen luchtgrenzen; andere maatstaven blijven zoals ze zijn. */
export function withAirLimits(indicator: Indicator, air: AirLimits = 'who'): Indicator {
  const limit = AIR_LIMITS[air][indicator.variable as 'nitrogenDioxide' | 'pm25'];
  if (indicator.method !== 'norm' || !limit) return indicator;
  const { short: _old, ...rest } = indicator;
  return { ...rest, reference: { ...indicator.reference, max: limit.year }, ...(limit.day ? { short: { days: 1, max: limit.day } } : {}) };
}

/** Aandelen als procenten op `step` afgerond, samen precies 100 (grootste rest): zo telt een kolom in een tabel op. */
export function percents(shares: number[], step = 0.1): number[] {
  if (!shares.length) return [];
  const units = Math.round(100 / step);
  const raw = shares.map((s) => s * units);
  const out = raw.map((r) => Math.floor(r + 1e-9));
  const missing = units - out.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - out[i], i] as const).sort((a, b) => b[0] - a[0]).slice(0, Math.max(0, missing)).forEach(([, i]) => { out[i] += 1; });
  return out.map((u) => +(u * step).toFixed(6));
}

/** Genoeg gemeten om het venster een waarde te geven? */
export function covered(inside: Dated[], window: ScoreWindow, sparse = false) {
  // Een jaar: metingen in minstens acht verschillende maanden (met de hand gemeten: vier).
  if (window === 'year') return new Set(inside.map((p) => p.observed_at.slice(0, 7))).size >= (sparse ? 4 : 8);
  const days = new Set(inside.map((p) => p.observed_at)).size;
  return days >= (sparse ? 1 : { day: 1, week: 5, month: 20 }[window]);
}

export function summarise(values: number[], summary: Summary) {
  return summary === 'max' ? Math.max(...values) : summary === 'last' ? values.at(-1)! : mean(values)!;
}

/**
 * Hetzelfde venster in dit en eerdere jaren (zelfde kalenderdagen), nieuwste eerst. Jaren die niet genoeg
 * gemeten zijn, vallen weg. [0] is het venster dat op `until` eindigt; ontbreekt dat, dan is de lijst leeg.
 */
export function samePeriodValues(points: Dated[], until: string, window: ScoreWindow, summary: Summary, sparse = false) {
  const usable = points.filter((p) => p.status !== 'suspect');
  const out: number[] = [];
  if (!usable.length) return out;
  const first = usable[0].observed_at;
  for (let i = 0; i < 40; i++) {
    const last = addYears(until, -i);
    const after = addDays(last, -WINDOW_DAYS[window]);
    if (after < addDays(first, window === 'year' ? -45 : -1)) break;
    const inside = usable.filter((p) => p.observed_at > after && p.observed_at <= last);
    if (!covered(inside, window, sparse)) { if (i === 0) return out; continue; }
    out.push(summarise(inside.map((p) => p.value), summary));
  }
  return out;
}

/** Hetzelfde venster in eerdere jaren (zonder dit jaar), nieuwste eerst; voor een venster dat nog moet komen. */
export function earlierValues(points: Dated[], end: string, window: ScoreWindow, summary: Summary, sparse = false) {
  const usable = points.filter((p) => p.status !== 'suspect');
  const out: number[] = [];
  if (!usable.length) return out;
  const first = usable[0].observed_at;
  for (let i = 1; i <= 40; i++) {
    const last = addYears(end, -i);
    const after = addDays(last, -WINDOW_DAYS[window]);
    if (after < addDays(first, window === 'year' ? -45 : -1)) break;
    const inside = usable.filter((p) => p.observed_at > after && p.observed_at <= last);
    if (covered(inside, window, sparse)) out.push(summarise(inside.map((p) => p.value), summary));
  }
  return out;
}

/** Jaarvensters terug vanaf `until`; alleen jaren die (bijna) volledig gemeten zijn. */
export const yearlyValues = (points: Dated[], until: string, summary: 'mean' | 'max') => samePeriodValues(points, until, 'year', summary);

export type IndicatorResult = {
  id: string;
  theme: ScoreTheme;
  variable: string;
  method: 'norm' | 'baseline';
  value: number;
  score: number;
  previousScore: number | null;
  /** De laatste dag van het venster (de nieuwste meting die meetelt). */
  until: string;
  /** norm: de gebruikte advieswaarde (jaar- of daggrens). */
  reference?: number;
  /** baseline: gemiddelde van de eerdere jaren, hoeveel jaren, en hoeveel standaardafwijkingen slechter. */
  normal?: number;
  years?: number;
  deviation?: number;
  /** baseline: in hoeveel van de eerdere jaren het beter was dan nu ("droger dan 9 van de 10 eerdere jaren"). */
  worseThan?: number;
  /** Over hoeveel meetpunten (peilbuizen) gemiddeld is, als dat er meer dan één zijn. */
  stations?: number;
};

export const MIN_BASELINE_YEARS = 3;

/** Tot een halve standaardafwijking slechter is gewoon (100); bij 3 is de score 0. */
export const deviationScore = (worse: number) => Math.max(0, Math.min(100, 100 - Math.max(0, worse - 0.5) * 40));

/** Spreiding van een steekproef (n − 1): met maar drie tot tien jaren is dat de eerlijke schatting. */
export function spreadOf(values: number[], normal: number) {
  return values.length > 1 ? Math.sqrt(values.reduce((a, v) => a + (v - normal) ** 2, 0) / (values.length - 1)) : 0;
}

/** Hoe een venster wordt samengevat: een jaar volgens de maatstaf, kortere vensters gemiddeld (of de laatste stand). */
export const summaryFor = (indicator: Indicator, window: ScoreWindow): Summary =>
  (window === 'year' ? indicator.summary : indicator.summary === 'max' ? 'last' : 'mean');

/** Een waarde tegen dezelfde periode in eerdere jaren: gewoonlijk, hoeveel standaardafwijkingen slechter, en de score. */
export function against(value: number, history: number[], worse: 'higher' | 'lower', minSpread: number) {
  const normal = mean(history)!;
  // Bij een heel stabiele historie zou elk verschil enorm lijken; reken minstens met 5% van het gemiddelde en
  // met de kleinste zinvolle spreiding van de maatstaf (bv. 10 mm neerslagtekort).
  const sd = Math.max(spreadOf(history, normal), Math.abs(normal) * 0.05, minSpread);
  const deviation = ((worse === 'higher' ? value - normal : normal - value) / sd);
  return { normal, deviation, score: deviationScore(deviation) };
}

/** Welke regel geldt in dit venster: een norm met de passende grens, of eerdere jaren. */
export function ruleFor(indicator: Indicator, window: ScoreWindow):
  { method: 'norm'; reference: Reference } | { method: 'baseline'; worse: 'higher' | 'lower'; minSpread: number } {
  if (indicator.method === 'norm') return { method: 'norm', reference: referenceFor(indicator, window) };
  return { method: 'baseline', worse: indicator.worse, minSpread: indicator.minSpread };
}

/** De punten op datum, zonder verdachte waarden (een verdachte meting maakt een reeks niet actueel). */
function usable(points: Dated[]) {
  const good = points.filter((p) => p.status !== 'suspect');
  for (let i = 1; i < good.length; i++) {
    if (good[i].observed_at < good[i - 1].observed_at) return [...good].sort((a, b) => a.observed_at.localeCompare(b.observed_at));
  }
  return good;
}

/** Loopt de nieuwste meting te ver achter voor dit venster? */
export function isStale(points: Dated[], until: string, window: ScoreWindow, maxLag = 0) {
  const latest = usable(points).at(-1)?.observed_at;
  return latest !== undefined && latest < addDays(until, -Math.max(MAX_LAG[window], maxLag));
}

/**
 * Valt het venster buiten het seizoen waarin de maatstaf iets zegt? Een jaar bevat altijd een heel seizoen. De
 * maanden gelden voor het noordelijk halfrond; op het zuidelijk halfrond schuiven ze een half jaar op.
 */
export function outOfSeason(indicator: Indicator, end: string, window: ScoreWindow, latitude = 0) {
  if (!indicator.season || window === 'year') return false;
  const month = seasonMonth(Number(end.slice(5, 7)), latitude);
  return month < indicator.season[0] || month > indicator.season[1];
}

/** Waar het venster eindigt: bij `until`, of eerder als de reeks wat achterloopt. */
const windowEnd = (points: Dated[], until: string) => {
  const latest = points.at(-1)!.observed_at;
  return latest < until ? latest : until;
};

export function judge(indicator: Indicator, raw: Dated[], until: string, window: ScoreWindow = 'year', latitude = 0): IndicatorResult | null {
  const points = usable(raw);
  if (points.length === 0 || isStale(points, until, window, indicator.maxLag)) return null;
  const end = windowEnd(points, until);
  if (outOfSeason(indicator, end, window, latitude)) return null;
  const summary = summaryFor(indicator, window);
  const years = samePeriodValues(points, end, window, summary, indicator.sparse);
  if (!years.length) return null;
  const rule = ruleFor(indicator, window);
  const base = { id: indicator.id, theme: indicator.theme, variable: indicator.variable, method: rule.method, value: years[0], until: end };
  if (rule.method === 'norm') {
    return {
      ...base,
      reference: rule.reference.max,
      score: valueScore(years[0], rule.reference),
      previousScore: years.length > 1 ? valueScore(years[1], rule.reference) : null,
    };
  }
  const history = years.slice(1);
  if (history.length < MIN_BASELINE_YEARS) return null;
  const now = against(years[0], history, rule.worse, rule.minSpread);
  const before = history.length > MIN_BASELINE_YEARS ? against(history[0], history.slice(1), rule.worse, rule.minSpread).score : null;
  const worseThan = history.filter((h) => (rule.worse === 'higher' ? years[0] > h : years[0] < h)).length;
  return { ...base, ...now, years: history.length, previousScore: before, worseThan };
}

/** Eén slecht thema (onder 45) mag niet wegvallen in het gemiddelde: dan is het totaal hoogstens 'matig'. */
export const POOR = 45;
export const CAP_WHEN_POOR = 69;
const capped = (total: number | null, parts: (number | null)[]) =>
  total !== null && parts.some((p) => p !== null && p < POOR) ? Math.min(total, CAP_WHEN_POOR) : total;

export type ThemeScore = { theme: ScoreTheme; score: number | null };
export type Health = {
  score: number | null;
  /** De score van een jaar eerder, over dezelfde maatstaven als `comparable` (alleen wat er toen ook was). */
  previous: number | null;
  /** De score van nu over precies die maatstaven; het verschil met `previous` is de trend. */
  comparable: number | null;
  /** comparable − previous, of null. */
  change: number | null;
  trend: Trend | null;
  themes: ThemeScore[];
  indicators: IndicatorResult[];
  missing: ScoreTheme[];
  /** Het gewogen gemiddelde, en of de score daaronder begrensd is omdat een thema slecht scoort. */
  average: number | null;
  limited: boolean;
  /** De gewichten per thema waarmee gerekend is; een thema met 0 telt nergens mee, ook niet in de meldingen hieronder. */
  weights: ThemeWeights;
  /** Variabelen die er wel zijn maar te ver weg gemeten zijn, met de afstand in km. */
  far: { variable: string; km: number }[];
  /** Variabelen waarvan de nieuwste meting te oud is voor dit venster. */
  stale: { variable: string; until: string }[];
  /** Variabelen met recente metingen, maar te weinig (eerdere) jaren in deze periode om te vergelijken. */
  short: string[];
  /** Variabelen die in dit venster niets zeggen omdat het buiten hun seizoen valt (neerslagtekort in de winter). */
  offSeason: string[];
  window: ScoreWindow;
};

export type HealthOptions = {
  far?: Partial<Record<string, number>>; window?: ScoreWindow; /** Breedtegraad van het gebied (seizoenen). */ latitude?: number;
  /**
   * Meer meetpunten voor één variabele, elk met een eigen reeks (alle peilbuizen dicht genoeg bij het gebied). Elk punt
   * wordt tegen zijn eigen eerdere jaren afgezet; de maatstaf is het gemiddelde (zie combine).
   */
  members?: Partial<Record<string, Dated[][]>>;
  /** Een andere jaargrens voor een norm op deze plek (ammoniak: 1 of 3 µg/m³, zie shared/ammonia.ts). */
  references?: Partial<Record<string, number>>;
  /** Luchtgrenzen (standaard WHO 2021) en gewichten per thema (standaard THEME_WEIGHTS): Instellingen → Score. */
  air?: AirLimits;
  weights?: ThemeWeights;
};

/**
 * De maatstaf met de gekozen luchtgrenzen en een eigen jaargrens voor deze plek (ammoniak: 1 of 3 µg/m³, zie
 * shared/ammonia.ts).
 */
export function withReference(given: Indicator, references?: Partial<Record<string, number>>, air?: AirLimits): Indicator {
  const indicator = withAirLimits(given, air);
  const own = references?.[indicator.variable];
  return indicator.method === 'norm' && own !== undefined ? { ...indicator, reference: { ...indicator.reference, max: own } } : indicator;
}

/**
 * Eén maatstaf uit meerdere meetpunten: score, waarde, gewoonlijk en afwijking gemiddeld; zoveel eerdere jaren als het
 * kortste punt heeft. Een trend alleen als elk punt er een heeft.
 */
export function combine(results: IndicatorResult[]): IndicatorResult | null {
  if (results.length <= 1) return results[0] ?? null;
  const avg = (pick: (r: IndicatorResult) => number | undefined) => {
    const values = results.map(pick).filter((v): v is number => v !== undefined);
    return values.length === results.length ? mean(values)! : undefined;
  };
  const previous = results.every((r) => r.previousScore !== null) ? mean(results.map((r) => r.previousScore!)) : null;
  const years = results.every((r) => r.years !== undefined) ? Math.min(...results.map((r) => r.years!)) : undefined;
  const worseThan = avg((r) => r.worseThan);
  return {
    ...results[0],
    value: avg((r) => r.value)!,
    score: avg((r) => r.score)!,
    previousScore: previous,
    until: results.map((r) => r.until).sort().at(-1)!,
    normal: avg((r) => r.normal),
    deviation: avg((r) => r.deviation),
    years,
    worseThan: worseThan === undefined || years === undefined ? undefined : Math.min(years, Math.round(worseThan)),
    stations: results.length,
  };
}

/** `series` bevat per variabele de punten die er zijn; wat ontbreekt telt niet mee en wordt gemeld. */
export function health(series: Record<string, Dated[] | undefined>, until: string, options: HealthOptions = {}): Health {
  const far = options.far ?? {};
  const window = options.window ?? 'year';
  const indicators = INDICATORS.flatMap((indicator) => {
    const key = inputOf(indicator);
    const rule = withReference(indicator, options.references, options.air);
    const members = options.members?.[key];
    if (members?.length) {
      const result = combine(members.flatMap((points) => judge(rule, points, until, window, options.latitude) ?? []));
      return result ? [result] : [];
    }
    const usable = series[key] && far[key] === undefined;
    const result = usable ? judge(rule, series[key]!, until, window, options.latitude) : null;
    return result ? [result] : [];
  });
  // Per thema het gemiddelde van de maatstaven; daarna gewogen over de thema's die er zijn.
  const themeScores = (list: IndicatorResult[], key: 'score' | 'previousScore') => (Object.keys(THEME_WEIGHTS) as ScoreTheme[]).map((theme) => ({
    theme,
    score: mean(list.filter((i) => i.theme === theme).map((i) => i[key]!)),
  }));
  // Een thema met gewicht 0 telt niet mee, ook niet voor de grens bij een slecht thema.
  const weights = options.weights ?? THEME_WEIGHTS;
  const counted = (parts: ThemeScore[]) => parts.filter((t) => t.score !== null && weights[t.theme] > 0);
  const weighted = (parts: ThemeScore[]) => {
    const present = counted(parts);
    const total = present.reduce((a, t) => a + weights[t.theme], 0);
    return total ? present.reduce((a, t) => a + t.score! * weights[t.theme], 0) / total : null;
  };
  const total = (parts: ThemeScore[]) => capped(weighted(parts), counted(parts).map((t) => t.score));
  const themes = themeScores(indicators, 'score');
  const score = total(themes);
  // De trend vergelijkt gelijk met gelijk: alleen maatstaven die nu én een jaar eerder een oordeel hebben.
  const paired = indicators.filter((i) => i.previousScore !== null);
  const comparable = total(themeScores(paired, 'score'));
  const previous = total(themeScores(paired, 'previousScore'));
  // Wat ontbreekt, te oud of te kort is: alleen voor de vaste maatstaven (een aanvulling valt stil weg) van thema's die
  // meetellen.
  const required = INDICATORS.filter((i) => !i.optional && weights[i.theme] > 0);
  const status = required.map((i) => {
    const points = series[i.variable] ? usable(series[i.variable]!) : [];
    const present = points.length > 0 && far[i.variable] === undefined;
    const stale = present && isStale(points, until, window, i.maxLag);
    const judged = indicators.some((r) => r.id === i.id);
    const season = present && !stale && !judged && outOfSeason(i, windowEnd(points, until), window, options.latitude);
    return { i, points, present, stale, judged, season };
  });
  return {
    score, previous, comparable,
    change: comparable !== null && previous !== null ? comparable - previous : null,
    trend: trendOf(comparable, previous),
    themes,
    indicators,
    average: weighted(themes),
    limited: score !== null && score !== weighted(themes),
    missing: themes.filter((t) => t.score === null && weights[t.theme] > 0).map((t) => t.theme),
    weights,
    window,
    stale: status.flatMap((x) => (x.stale ? [{ variable: x.i.variable, until: x.points.at(-1)!.observed_at }] : [])),
    offSeason: status.flatMap((x) => (x.season ? [x.i.variable] : [])),
    short: status.flatMap((x) => (x.present && !x.stale && !x.judged && !x.season ? [x.i.variable] : [])),
    far: required.flatMap((i) => (far[i.variable] !== undefined && series[i.variable]?.length ? [{ variable: i.variable, km: far[i.variable]! }] : [])),
  };
}
