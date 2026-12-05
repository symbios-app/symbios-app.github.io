import { describe, expect, it } from 'vitest';
import { DEFAULTS, cleanDefaults } from '../src/data/local';
import { paramsFrom, stateFrom } from '../src/features/dashboard/useDashboardState';
import { chartRange } from '../src/ui/PeriodPicker';

describe('standaardkeuzes', () => {
  it('staan standaard op een week en vallen bij een oude of kapotte waarde terug', () => {
    expect([DEFAULTS.score, DEFAULTS.range, DEFAULTS.chart, DEFAULTS.compare]).toEqual(['week', 'week', 'week', 'week']);
    expect(cleanDefaults({ score: 'eeuw' as never, chart: 'month', reference: 'ja' as never })).toEqual({ ...DEFAULTS, chart: 'month' });
    expect(cleanDefaults(null)).toEqual(DEFAULTS);
  });

  it('gelden zolang de URL niets anders zegt, en komen niet in de URL', () => {
    const mine = { ...DEFAULTS, score: 'month' as const, range: 'year' as const, measures: false };
    const state = stateFrom(new URLSearchParams(), mine);
    expect([state.window, state.range, state.measures]).toEqual(['month', 'year', false]);
    expect(paramsFrom(state, undefined, mine).toString()).toBe('');
    // Een gedeelde link met een keuze gaat voor; ook "jaar" en "maatregelen aan" staan er dan expliciet in.
    const shared = stateFrom(new URLSearchParams('score=jaar&maatregelen=aan&periode=week'), mine);
    expect([shared.window, shared.measures, shared.range]).toEqual(['year', true, 'week']);
    expect(paramsFrom(shared, undefined, mine).toString()).toBe('periode=week&maatregelen=aan&score=jaar');
  });

  it('geeft maand- en jaarreeksen een periode waarin iets te zien is', () => {
    expect(chartRange('week', 'day')).toBe('week');
    expect(chartRange('week', 'month')).toBe('year');
    expect(chartRange('5year', 'month')).toBe('5year');
    expect(chartRange('week', 'year')).toBe('all');
  });
});
