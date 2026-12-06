// Vorstdagen, de langste droge periode en wat gewoonlijk is (shared/climate.ts).
import { describe, expect, it } from 'vitest';
import { frostDays, longestDryRun, secondsToHours, usual } from './climate';
import { addDays } from './dates';

const days = (from: string, values: number[]) => values.map((value, i) => ({ observed_at: addDays(from, i), value }));

describe('vorst', () => {
  it('telt dagen met een minimum onder 0 °C, en over hoeveel dagen', () => {
    const points = days('2026-12-01', [1.2, -0.4, 0, -3, 2]);
    expect(frostDays(points, '2026-12-01', '2026-12-05')).toEqual({ days: 2, of: 5 });
    expect(frostDays(points, '2026-12-03', '2026-12-04')).toEqual({ days: 1, of: 2 });
    expect(frostDays(points, '2027-01-01', '2027-01-07')).toBeNull();
  });
});

describe('droge periode', () => {
  it('vindt de langste reeks dagen onder 1 mm, met begin en eind', () => {
    const points = days('2026-07-01', [0, 0.4, 3, 0, 0, 0.9, 0, 5]);
    expect(longestDryRun(points, '2026-07-01', '2026-07-08')).toEqual({ days: 4, from: '2026-07-04', to: '2026-07-07', of: 8 });
  });

  it('een ontbrekende dag breekt de reeks; zonder droge dag is de langste 0', () => {
    const gap = [...days('2026-07-01', [0, 0]), ...days('2026-07-04', [0])];
    expect(longestDryRun(gap, '2026-07-01', '2026-07-04')?.days).toBe(2);
    expect(longestDryRun(days('2026-07-01', [4, 6]), '2026-07-01', '2026-07-02')).toEqual({ days: 0, from: null, to: null, of: 2 });
  });
});

describe('gewoonlijk', () => {
  // Vijf jaar met elk jaar in de eerste week van december één vorstdag meer.
  const points = [2021, 2022, 2023, 2024, 2025, 2026].flatMap((year, i) =>
    days(`${year}-12-01`, Array.from({ length: 7 }, (_, d) => (d < i ? -1 : 3))));
  const frost = (p: typeof points, f: string, t: string) => frostDays(p, f, t)?.days ?? null;

  it('is de mediaan van dezelfde periode in eerdere jaren', () => {
    // 2021–2025 hadden 0, 1, 2, 3 en 4 vorstdagen.
    expect(usual(points, '2026-12-01', '2026-12-07', frost)).toBe(2);
  });

  it('heeft minstens drie eerdere jaren nodig, en geen periode langer dan een jaar', () => {
    expect(usual(points, '2023-12-01', '2023-12-07', frost)).toBeNull();
    expect(usual(points, '2025-01-01', '2026-12-07', frost)).toBeNull();
  });
});

it('rekent zonneschijn om van seconden naar uren', () => {
  expect(secondsToHours(28_800)).toBe(8);
});
