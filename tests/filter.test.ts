import { describe, expect, it } from 'vitest';
import type { AreaSummary } from '../src/data';
import { applyFilters, filtersFrom, paramsFrom } from '../src/features/areas/filter';
import { spread } from '../src/features/areas/spread';

const item = (name: string, score: number, extra: object = {}) => ({
  area: { name, slug: name, provinces: ['Utrecht'], type: 'bos', managers: ['A'], natura2000: true, ha: 100, ...extra },
  health: { score },
}) as unknown as AreaSummary;

const items = [item('Éen', 80, { ha: 10 }), item('Twee', 40, { natura2000: false }), item('Drie', 60, { type: 'heide', managers: ['B'] })];
const run = (query: string) => applyFilters(items, filtersFrom(new URLSearchParams(query))).map((s) => s.area.name);

describe('filteren', () => {
  it('sorteert op naam, score of grootte', () => {
    expect(run('')).toEqual(['Drie', 'Éen', 'Twee']);
    expect(run('sort=worst')).toEqual(['Twee', 'Drie', 'Éen']);
    expect(run('sort=best')).toEqual(['Éen', 'Drie', 'Twee']);
    expect(run('sort=size').at(-1)).toBe('Éen');
  });

  it('combineert filters en negeert accenten', () => {
    expect(run('q=een')).toEqual(['Éen']);
    expect(run('type=heide&beheerder=B')).toEqual(['Drie']);
    expect(run('status=park')).toEqual(['Twee']);
    expect(run('status=onzin&sort=onzin&provincie=Utrecht')).toHaveLength(3);
  });

  it('zet alleen gekozen filters in de URL', () => {
    expect(paramsFrom(filtersFrom(new URLSearchParams('sort=name&q=&type=bos&x=1'))).toString()).toBe('type=bos');
  });
});

describe('kaartpunten spreiden', () => {
  it('houdt punten op afstand en laat losse punten met rust', () => {
    const out = spread([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 5, y: 3 }, { x: 500, y: 500 }], 31);
    for (let i = 0; i < 3; i++) {
      for (let j = i + 1; j < 3; j++) expect(Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y)).toBeGreaterThan(30);
    }
    expect(out[3]).toEqual({ x: 500, y: 500 });
  });
});
