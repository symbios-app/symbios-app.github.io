import { describe, expect, it } from 'vitest';
import { contrast, monthShift, quantile, type Contrast } from '../shared/contrast';
import { nextMonth, type Month } from '../shared/monthly';
import { explain, distanceKm, type Explanation } from '../src/features/compare/explain';
import { nl } from '../src/i18n/nl';
import { en } from '../src/i18n/en';

/** Vier jaar maandwaarden uit een seizoenscurve (−1 in januari tot +1 in juli). */
const months = (value: (season: number, i: number) => number, n = 48, from = '2020-01'): Month[] =>
  Array.from({ length: n }, (_, i) => ({ month: nextMonth(from, i), value: value(-Math.cos((2 * Math.PI * i) / 12), i) }));
const base = months((s) => 25 + 8 * s);
const input = {
  a: 'Veluwe', b: 'Biesbosch', kind: 'soilWater' as const, mode: 'places' as const, caveats: [], details: true,
  value: (v: number) => `${v.toFixed(1).replace('.', ',')} %`, number: (v: number, d: number) => v.toFixed(d).replace('.', ','),
  monthName: (m: number) => ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'][m - 1],
};

describe('twee reeksen vergelijken', () => {
  it('rekent percentielen en maandverschuivingen goed', () => {
    expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(quantile([0, 10], 0.1)).toBe(1);
    expect([monthShift(12, 1), monthShift(1, 12), monthShift(1, 7), monthShift(3, 3)]).toEqual([1, -1, 6, 0]);
  });

  it('herkent elk patroon', () => {
    const pattern = (value: (s: number) => number) => (contrast(base, months(value)) as Contrast).pattern;
    expect(pattern((s) => 25 + 8 * s + 0.1)).toBe('same');
    expect(pattern((s) => 31 + 8 * s)).toBe('up');
    expect(pattern((s) => 19 + 8 * s)).toBe('down');
    // Gelijke dalen, hogere of lagere pieken (het voorbeeld Veluwe tegenover Biesbosch).
    expect(pattern((s) => (s < 0 ? 25 + 8 * s : 25 + 16 * s))).toBe('peaksUp');
    expect(pattern((s) => (s < 0 ? 25 + 8 * s : 25 + 3 * s))).toBe('peaksDown');
    expect(pattern((s) => (s > 0 ? 25 + 8 * s : 25 + 3 * s))).toBe('lowsUp');
    expect(pattern((s) => (s > 0 ? 25 + 8 * s : 25 + 16 * s))).toBe('lowsDown');
    expect(pattern((s) => 25 + 14 * s)).toBe('wider');
    expect(pattern((s) => 25 + 3 * s)).toBe('narrower');
  });

  it('ziet wanneer de pieken vallen en of ze samen op en neer gaan', () => {
    // Een maand later, met dezelfde vorm.
    const later = months((_, i) => 25 + 8 * -Math.cos((2 * Math.PI * (i - 1)) / 12));
    const result = contrast(base, later) as Contrast;
    expect(result.timing).toEqual({ peakA: 7, peakB: 8, shift: 1 });
    expect(result.together!.r).toBeGreaterThan(0.8);
    // Zonder seizoen hangen deze twee nergens samen: de afwijkingen zijn nul of puur toeval.
    const wobble = months((s, i) => 25 + 8 * s + ((i * 7) % 5) - 2);
    const other = months((s, i) => 25 + 8 * s + ((i * 3) % 4) - 1.5);
    const loose = contrast(wobble, other) as Contrast;
    expect(loose.together!.r).toBeGreaterThan(0.9);
    expect(Math.abs(loose.together!.withoutSeason!)).toBeLessThan(0.5);
  });

  it('vergelijkt alleen maanden die beide hebben, en zegt het bij te weinig', () => {
    const gaps = months((s, i) => (i % 2 ? null as unknown as number : 25 + 8 * s));
    expect((contrast(base, gaps) as Contrast).n).toBe(24);
    expect(contrast(base.slice(0, 11), base.slice(0, 11))).toBe('tooFew');
    // Twee jaren: drie gedeelde maanden zijn genoeg; dalen en pieken zijn dan de laagste en hoogste maand.
    const years = contrast(base.slice(0, 12), months((s) => 25 + 12 * s).slice(0, 12), 'years') as Contrast;
    expect(years.pattern).toBe('wider');
    expect(years.together).toBeNull();
    expect(years.peaks.b).toBeCloseTo(37, 5);
  });

  it('legt het verschil in woorden uit, per soort meetwaarde', () => {
    const result = contrast(base, months((s) => (s < 0 ? 25 + 8 * s : 25 + 16 * s)));
    const text = explain(result, input, nl.compare.explain) as Explanation;
    expect(text.what).toBe('De dalen (de droogste maanden) van Veluwe en Biesbosch liggen ongeveer even hoog (18,1 % en 18,1 %), maar de pieken (de natste maanden) van Biesbosch liggen veel hoger: 38,9 % tegen 31,9 %.');
    expect(text.meaning).toMatch(/^In droge tijd drogen beide even ver uit, maar in natte tijd wordt Biesbosch natter\./);
    expect(text.together).toMatch(/^Door het jaar gaan ze sterk samen op en neer \(r = /);
    expect(text.timing).toBeNull();
    // Dezelfde vorm voor grondwater (diepte) leest anders: dieper wegzakken in droge tijd.
    expect((explain(result, { ...input, kind: 'depth' }, nl.compare.explain) as Explanation).meaning).toMatch(/in droge tijd zakt het bij Biesbosch dieper weg/);
    // Twee jaren: de oorzaak is het weer, niet de plek.
    expect((explain(result, { ...input, a: '2023', b: '2024', mode: 'years' }, nl.compare.explain) as Explanation).meaning).toBe(nl.compare.explain.kinds.soilWater.years);
    expect(explain('tooFew', input, en.compare.explain)).toBe('Too few months in which both have a value to explain the difference (at least 12).');
  });

  it('waarschuwt als twee plekken dezelfde modelcel delen', () => {
    expect(distanceKm({ lat: 52.3, lon: 5.11 }, { lat: 52.3, lon: 5.11 })).toBe(0);
    expect(distanceKm({ lat: 52.1, lon: 5.85 }, { lat: 51.75, lon: 4.8 })).toBeCloseTo(80, -1);
    const same = explain(contrast(base, base), { ...input, caveats: [{ id: 'sameCell', km: 9 }, { id: 'wells' }] }, nl.compare.explain) as Explanation;
    expect(same.meaning).toBe(nl.compare.explain.noDifference);
    expect(same.caveats).toEqual([nl.compare.explain.sameCell(9), nl.compare.explain.wells]);
  });

  it('kent het halfrond: omgekeerde seizoenen, de evenaar en tegengesteld samenhangen', () => {
    // Veluwe (piek in juli) tegenover Australië (piek in januari), met afwijkingen die los van elkaar staan.
    const veluwe = months((s, i) => 14.8 + 8 * s + ((i * 7) % 5) * 0.3);
    const australia = months((s, i) => 29.9 - 6 * s + ((i * 3) % 4) * 0.3);
    const result = contrast(veluwe, australia) as Contrast;
    expect(result.together!.r).toBeLessThan(-0.8);
    const where = { a: { lat: 52.1, lon: 5.8 }, b: { lat: -25, lon: 134 } };
    const text = explain(result, { ...input, a: 'Veluwe', b: 'Australia', kind: 'warm', where }, nl.compare.explain) as Explanation;
    expect(text.timing).toMatch(/^De seizoenen zijn omgekeerd: Australia ligt op het zuidelijk halfrond \(pieken in (januari|februari) tegen juli\)\.$/);
    expect(text.together).toMatch(/^Door de omgekeerde seizoenen lopen ze tegengesteld \(r = -0,9/);
    expect(text.together).not.toMatch(/nauwelijks samen op en neer \(r = -0,9/);
    expect(text.together).toContain(nl.compare.explain.far);
    expect(text.place).toBe('Australia ligt 27° dichter bij de evenaar.');
    expect(text.meaning).toMatch(/^Australia is het hele jaar warmer\. Mogelijke oorzaken: dichter bij de evenaar/);
    expect(JSON.stringify(text)).not.toMatch(/zuidelijker|noordelijker|demping/);
    // Zonder ligging (twee jaren van één plek) geen halfrond en geen evenaar.
    const years = explain(result, { ...input, a: '2023', b: '2024', kind: 'warm', mode: 'years', where }, nl.compare.explain) as Explanation;
    expect(years.place).toBeNull();
    expect(years.timing ?? '').not.toMatch(/omgekeerd/);
  });

  it('noemt de r-waarden alleen met Meer details', () => {
    const later = months((_, i) => 25 + 8 * -Math.cos((2 * Math.PI * (i - 1)) / 12));
    const plain = explain(contrast(base, later), { ...input, details: false }, nl.compare.explain) as Explanation;
    expect(plain.together).toMatch(/^Door het jaar gaan ze sterk samen op en neer\./);
    expect(plain.together).not.toContain('r =');
  });
});
