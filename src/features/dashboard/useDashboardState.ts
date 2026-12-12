// Tabblad, periode en weergavekeuzes staan in de URL: een gedeelde link toont hetzelfde. Zonder keuze in de URL
// gelden de standaardkeuzes uit Instellingen → Geavanceerd (src/data/local.ts).
//
// Eén tijdkeuze stuurt alles (docs/decisions/029-een-tijdkeuze.md): de toestand, de tegels, de kaart, de soorten en de
// grafieken. Een grafiek met een eigen periode heet "Aangepast" en kan terug.
import { useSearchParams } from 'react-router';
import { periodOf, type Period, type RangeId, type Step } from '../../../shared/aggregate';
import type { ScoreWindow } from '../../../shared/score';
import { DEFAULTS, useDefaults, type Defaults } from '../../data/local';

export const TAB_IDS = ['overview', 'biodiversity', 'species', 'water', 'soil', 'climate', 'air', 'analysis', 'management'] as const;
export type TabId = (typeof TAB_IDS)[number];
const STEPS = ['auto', 'day', 'week', 'month', 'year'] as const;
export type StepChoice = Step | 'auto';

/** De tijdkeuze: een dag, een vaste lengte tot gisteren, of eigen data (`van`, `tot`). */
export type TimeChoice = 'day' | RangeId;
export const TIME_CHOICES: TimeChoice[] = ['day', 'week', 'month', 'year', '5year', 'all', 'custom'];

/** Over welk venster de toestand gaat: dag tot jaar zoals gekozen, langer of eigen data over het laatste jaar. */
export const windowOf = (time: TimeChoice): ScoreWindow => (time === 'day' || time === 'week' || time === 'month' || time === 'year' ? time : 'year');

/** De periode van tegels, kaart en soorten: bij Dag alleen die dag. */
export function periodOfTime(time: TimeChoice, first: string, last: string, from?: string, to?: string): Period {
  return time === 'day' ? { from: last, to: last } : periodOf(time, first, last, from, to);
}

/** De periode van een grafiek: minstens een week (één dag is één punt). */
export const chartRangeOf = (time: TimeChoice): RangeId => (time === 'day' ? 'week' : time);

/** Oude links: het venster van de score stond in `score`. */
const WINDOW_PARAM: Record<ScoreWindow, string> = { day: 'dag', week: 'week', month: 'maand', year: 'jaar' };

/** Nederlandse namen in de URL. */
const TAB_PARAM: Record<TabId, string> = {
  overview: '', biodiversity: 'biodiversiteit', species: 'soorten', water: 'water', soil: 'bodem', climate: 'klimaat', air: 'lucht', analysis: 'analyse', management: 'beheer',
};

export type DashboardState = {
  tab: TabId; time: TimeChoice; step: StepChoice; from: string; to: string; measures: boolean; reference: boolean; well: string;
  /** Omgevingskaart: wat erop staat en wanneer ('now' of een datum). */
  layer: string;
  moment: string;
  /** Welke grafiek een themablad toont (de gekozen tegel); leeg = de eerste. */
  chart: string;
  /** De grafiek vergelijkt dezelfde periode in eerdere jaren. */
  years: boolean;
};

const onOff = (value: string | null, fallback: boolean) => (value === 'uit' ? false : value === 'aan' ? true : fallback);

export function stateFrom(params: URLSearchParams, d: Defaults = DEFAULTS): DashboardState {
  const time = params.get('periode') as TimeChoice;
  const step = params.get('per') as StepChoice;
  const legacy = (Object.keys(WINDOW_PARAM) as ScoreWindow[]).find((w) => WINDOW_PARAM[w] === params.get('score'));
  return {
    tab: TAB_IDS.find((id) => TAB_PARAM[id] === (params.get('tab') ?? '')) ?? 'overview',
    time: TIME_CHOICES.includes(time) ? time : legacy ?? d.period,
    step: (STEPS as readonly string[]).includes(step) ? step : d.step,
    from: params.get('van') ?? '',
    to: params.get('tot') ?? '',
    measures: onOff(params.get('maatregelen'), d.measures),
    reference: onOff(params.get('advies'), d.reference),
    well: params.get('put') ?? '',
    layer: params.get('kaart') ?? '',
    moment: /^\d{4}-\d{2}-\d{2}$/.test(params.get('moment') ?? '') ? params.get('moment')! : 'now',
    chart: params.get('grafiek') ?? '',
    years: onOff(params.get('jaren'), d.years),
  };
}

export function paramsFrom(state: DashboardState, base = new URLSearchParams(), d: Defaults = DEFAULTS) {
  const params = new URLSearchParams(base);
  const set = (key: string, value: string) => (value ? params.set(key, value) : params.delete(key));
  set('tab', TAB_PARAM[state.tab]);
  set('periode', state.time === d.period ? '' : state.time);
  set('per', state.step === d.step ? '' : state.step);
  set('van', state.time === 'custom' ? state.from : '');
  set('tot', state.time === 'custom' ? state.to : '');
  set('maatregelen', state.measures === d.measures ? '' : state.measures ? 'aan' : 'uit');
  set('advies', state.reference === d.reference ? '' : state.reference ? 'aan' : 'uit');
  set('put', state.well);
  set('kaart', state.layer);
  set('moment', state.moment === 'now' ? '' : state.moment);
  set('grafiek', state.chart);
  set('jaren', state.years === d.years ? '' : state.years ? 'aan' : 'uit');
  // Van vóór de ene tijdkeuze.
  for (const old of ['score', 'vgl', 'venster', 'einde']) params.delete(old);
  return params;
}

export function useDashboardState() {
  const [params, setParams] = useSearchParams();
  const d = useDefaults();
  const state = stateFrom(params, d);
  const change = (part: Partial<DashboardState>) =>
    setParams(paramsFrom({ ...state, ...part }, params, d), { replace: true, preventScrollReset: true });
  return [state, change] as const;
}
