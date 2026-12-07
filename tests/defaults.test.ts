import { describe, expect, it } from 'vitest';
import { DEFAULTS, cleanDefaults } from '../src/data/local';
import { paramsFrom, stateFrom, windowOf } from '../src/features/dashboard/useDashboardState';
import { chartRange } from '../src/ui/PeriodPicker';

describe('standaardkeuzes', () => {
  it('staan standaard op een week en vallen bij een oude of kapotte waarde terug', () => {
    expect(DEFAULTS.period).toBe('week');
    expect(cleanDefaults({ period: 'eeuw' as never, step: 'month', reference: 'ja' as never })).toEqual({ ...DEFAULTS, step: 'month' });
    expect(cleanDefaults(null)).toEqual(DEFAULTS);
    // Van vóór de ene tijdkeuze: de periodebalk, anders het venster van de score.
    expect(cleanDefaults({ range: 'year', score: 'day' } as never).period).toBe('year');
    expect(cleanDefaults({ score: 'day' } as never).period).toBe('day');
  });

  it('gelden zolang de URL niets anders zegt, en komen niet in de URL', () => {
    const mine = { ...DEFAULTS, period: 'month' as const, measures: false };
    const state = stateFrom(new URLSearchParams(), mine);
    expect([state.time, windowOf(state.time), state.measures]).toEqual(['month', 'month', false]);
    expect(paramsFrom(state, undefined, mine).toString()).toBe('');
    // Een gedeelde link met een keuze gaat voor; ook "maatregelen aan" staat er dan expliciet in.
    const shared = stateFrom(new URLSearchParams('periode=5year&maatregelen=aan'), mine);
    expect([shared.time, windowOf(shared.time), shared.measures]).toEqual(['5year', 'year', true]);
    expect(paramsFrom(shared, undefined, mine).toString()).toBe('periode=5year&maatregelen=aan');
    // Een oude link met alleen het venster van de score: dat wordt de tijdkeuze; de oude sleutels verdwijnen.
    const old = stateFrom(new URLSearchParams('score=jaar&vgl=temperature'), mine);
    expect(old.time).toBe('year');
    expect(paramsFrom(old, new URLSearchParams('score=jaar&vgl=temperature'), mine).toString()).toBe('periode=year');
  });

  it('geeft maand- en jaarreeksen een periode waarin iets te zien is', () => {
    expect(chartRange('week', 'day')).toBe('week');
    expect(chartRange('week', 'month')).toBe('year');
    expect(chartRange('5year', 'month')).toBe('5year');
    expect(chartRange('week', 'year')).toBe('all');
  });
});
