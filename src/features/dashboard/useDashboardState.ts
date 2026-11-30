// Tabblad, periode en weergavekeuzes staan in de URL: een gedeelde link toont hetzelfde.
import { useSearchParams } from 'react-router';
import type { RangeId, Step } from '../../../shared/aggregate';
import type { ScoreWindow } from '../../../shared/score';
import type { YearCompareState } from './YearCompare';

export const TAB_IDS = ['overview', 'biodiversity', 'species', 'water', 'soil', 'climate', 'air', 'analysis', 'management'] as const;
export type TabId = (typeof TAB_IDS)[number];
const RANGES: RangeId[] = ['week', 'month', 'year', '5year', 'all', 'custom'];
const STEPS = ['auto', 'day', 'week', 'month', 'year'] as const;
export type StepChoice = Step | 'auto';

const WINDOW_PARAM: Record<ScoreWindow, string> = { day: 'dag', week: 'week', month: 'maand', year: '' };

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

export function stateFrom(params: URLSearchParams): DashboardState {
  const range = params.get('periode') as RangeId;
  const step = params.get('per') as StepChoice;
  return {
    tab: TAB_IDS.find((id) => TAB_PARAM[id] === (params.get('tab') ?? '')) ?? 'overview',
    range: RANGES.includes(range) ? range : 'year',
    step: (STEPS as readonly string[]).includes(step) ? step : 'auto',
    from: params.get('van') ?? '',
    to: params.get('tot') ?? '',
    measures: params.get('maatregelen') !== 'uit',
    reference: params.get('advies') !== 'uit',
    well: params.get('put') ?? '',
    layer: params.get('kaart') ?? '',
    compare: {
      variable: params.get('vgl') ?? '',
      window: (Object.keys(WINDOW_PARAM) as ScoreWindow[]).find((w) => (WINDOW_PARAM[w] || 'jaar') === params.get('venster')) ?? 'week',
      end: /^\d{4}-\d{2}-\d{2}$/.test(params.get('einde') ?? '') ? params.get('einde')! : '',
    },
    moment: /^\d{4}-\d{2}-\d{2}$/.test(params.get('moment') ?? '') ? params.get('moment')! : 'now',
    window: (Object.keys(WINDOW_PARAM) as ScoreWindow[]).find((w) => WINDOW_PARAM[w] === (params.get('score') ?? '')) ?? 'year',
  };
}

export function paramsFrom(state: DashboardState, base = new URLSearchParams()) {
  const params = new URLSearchParams(base);
  const set = (key: string, value: string) => (value ? params.set(key, value) : params.delete(key));
  set('tab', TAB_PARAM[state.tab]);
  set('periode', state.range === 'year' ? '' : state.range);
  set('per', state.step === 'auto' ? '' : state.step);
  set('van', state.range === 'custom' ? state.from : '');
  set('tot', state.range === 'custom' ? state.to : '');
  set('maatregelen', state.measures ? '' : 'uit');
  set('advies', state.reference ? '' : 'uit');
  set('put', state.well);
  set('score', WINDOW_PARAM[state.window]);
  set('kaart', state.layer);
  set('vgl', state.compare.variable);
  set('venster', state.compare.window === 'week' ? '' : WINDOW_PARAM[state.compare.window] || 'jaar');
  set('einde', state.compare.end);
  set('moment', state.moment === 'now' ? '' : state.moment);
  return params;
}

export function useDashboardState() {
  const [params, setParams] = useSearchParams();
  const state = stateFrom(params);
  const change = (part: Partial<DashboardState>) =>
    setParams(paramsFrom({ ...state, ...part }, params), { replace: true, preventScrollReset: true });
  return [state, change] as const;
}
