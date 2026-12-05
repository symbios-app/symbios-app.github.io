// Tabblad, periode en weergavekeuzes staan in de URL: een gedeelde link toont hetzelfde. Zonder keuze in de URL
// gelden de standaardkeuzes uit Instellingen → Geavanceerd (src/data/local.ts).
import { useSearchParams } from 'react-router';
import type { RangeId, Step } from '../../../shared/aggregate';
import type { ScoreWindow } from '../../../shared/score';
import { DEFAULTS, useDefaults, type Defaults } from '../../data/local';
import type { YearCompareState } from './YearCompare';

export const TAB_IDS = ['overview', 'biodiversity', 'species', 'water', 'soil', 'climate', 'air', 'analysis', 'management'] as const;
export type TabId = (typeof TAB_IDS)[number];
const RANGES: RangeId[] = ['week', 'month', 'year', '5year', 'all', 'custom'];
const STEPS = ['auto', 'day', 'week', 'month', 'year'] as const;
export type StepChoice = Step | 'auto';

const WINDOW_PARAM: Record<ScoreWindow, string> = { day: 'dag', week: 'week', month: 'maand', year: 'jaar' };
const windowFrom = (value: string | null) => (Object.keys(WINDOW_PARAM) as ScoreWindow[]).find((w) => WINDOW_PARAM[w] === value);

/** Nederlandse namen in de URL. */
const TAB_PARAM: Record<TabId, string> = {
  overview: '', biodiversity: 'biodiversiteit', species: 'soorten', water: 'water', soil: 'bodem', climate: 'klimaat', air: 'lucht', analysis: 'analyse', management: 'beheer',
};

export type DashboardState = {
  tab: TabId; range: RangeId; step: StepChoice; from: string; to: string; measures: boolean; reference: boolean; well: string;
  /** Over welke periode de toestandsscore gaat. */
  window: ScoreWindow;
  /** Omgevingskaart: wat erop staat en wanneer ('now' of een datum). */
  layer: string;
  moment: string;
  /** Zelfde periode in eerdere jaren: variabele, venster en einddatum. */
  compare: YearCompareState;
};

const onOff = (value: string | null, fallback: boolean) => (value === 'uit' ? false : value === 'aan' ? true : fallback);

export function stateFrom(params: URLSearchParams, d: Defaults = DEFAULTS): DashboardState {
  const range = params.get('periode') as RangeId;
  const step = params.get('per') as StepChoice;
  return {
    tab: TAB_IDS.find((id) => TAB_PARAM[id] === (params.get('tab') ?? '')) ?? 'overview',
    range: RANGES.includes(range) ? range : d.range,
    step: (STEPS as readonly string[]).includes(step) ? step : d.step,
    from: params.get('van') ?? '',
    to: params.get('tot') ?? '',
    measures: onOff(params.get('maatregelen'), d.measures),
    reference: onOff(params.get('advies'), d.reference),
    well: params.get('put') ?? '',
    layer: params.get('kaart') ?? '',
    compare: {
      variable: params.get('vgl') ?? '',
      window: windowFrom(params.get('venster')) ?? d.compare,
      end: /^\d{4}-\d{2}-\d{2}$/.test(params.get('einde') ?? '') ? params.get('einde')! : '',
    },
    moment: /^\d{4}-\d{2}-\d{2}$/.test(params.get('moment') ?? '') ? params.get('moment')! : 'now',
    window: windowFrom(params.get('score')) ?? d.score,
  };
}

export function paramsFrom(state: DashboardState, base = new URLSearchParams(), d: Defaults = DEFAULTS) {
  const params = new URLSearchParams(base);
  const set = (key: string, value: string) => (value ? params.set(key, value) : params.delete(key));
  set('tab', TAB_PARAM[state.tab]);
  set('periode', state.range === d.range ? '' : state.range);
  set('per', state.step === d.step ? '' : state.step);
  set('van', state.range === 'custom' ? state.from : '');
  set('tot', state.range === 'custom' ? state.to : '');
  set('maatregelen', state.measures === d.measures ? '' : state.measures ? 'aan' : 'uit');
  set('advies', state.reference === d.reference ? '' : state.reference ? 'aan' : 'uit');
  set('put', state.well);
  set('score', state.window === d.score ? '' : WINDOW_PARAM[state.window]);
  set('kaart', state.layer);
  set('vgl', state.compare.variable);
  set('venster', state.compare.window === d.compare ? '' : WINDOW_PARAM[state.compare.window]);
  set('einde', state.compare.end);
  set('moment', state.moment === 'now' ? '' : state.moment);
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
