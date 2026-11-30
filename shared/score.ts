// De gezondheidsscore: eenvoudig en na te rekenen. Indicatief, niet wetenschappelijk gevalideerd.
import { addDays } from './dates';

export type Reference = { min?: number; max?: number; tolerance: number };
export type Dated = { observed_at: string; value: number; status?: 'ok' | 'suspect' };
export type Trend = 'up' | 'down' | 'flat';

/** 100 binnen de referentie, daarbuiten lineair naar 0 over `tolerance`. */
export function valueScore(value: number, ref: Reference) {
  const below = ref.min === undefined ? 0 : Math.max(0, ref.min - value);
  const above = ref.max === undefined ? 0 : Math.max(0, value - ref.max);
  const distance = Math.max(below, above);
  return Math.max(0, 100 * (1 - distance / ref.tolerance));
}

export const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

/** Gemiddelde van de betrouwbare punten na `after` tot en met `until`. */
export function windowMean(points: Dated[], after: string, until: string) {
  return mean(points.filter((p) => p.status !== 'suspect' && p.observed_at > after && p.observed_at <= until).map((p) => p.value));
}

export const THEME_WEIGHTS = { biodiversity: 0.35, water: 0.25, soil: 0.25, climate: 0.15 } as const;
export type ScoreTheme = keyof typeof THEME_WEIGHTS;

export type ScoreInput = { theme: ScoreTheme; variable: string; reference: Reference; points: Dated[] };

export type ThemeScore = {
  theme: ScoreTheme;
  score: number | null;
  previous: number | null;
  parts: { variable: string; value: number; score: number }[];
};

export type Health = {
  score: number | null;
  previous: number | null;
  trend: Trend | null;
  themes: ThemeScore[];
  /** Thema's zonder gegevens; de andere tellen dan samen voor 100%. */
  missing: ScoreTheme[];
};

export function trendOf(now: number | null, before: number | null, margin = 2): Trend | null {
  if (now === null || before === null) return null;
  return now - before > margin ? 'up' : before - now > margin ? 'down' : 'flat';
}

/** Vergelijkt het jaar tot en met `until` met het jaar daarvoor. */
export function health(inputs: ScoreInput[], until: string): Health {
  const yearAgo = addDays(until, -365);
  const twoYearsAgo = addDays(until, -730);
  const themes = (Object.keys(THEME_WEIGHTS) as ScoreTheme[]).map((theme): ThemeScore => {
    const now: ThemeScore['parts'] = [];
    const before: number[] = [];
    for (const input of inputs.filter((i) => i.theme === theme)) {
      const value = windowMean(input.points, yearAgo, until);
      if (value !== null) now.push({ variable: input.variable, value, score: valueScore(value, input.reference) });
      const old = windowMean(input.points, twoYearsAgo, yearAgo);
      if (old !== null) before.push(valueScore(old, input.reference));
    }
    return { theme, parts: now, score: mean(now.map((p) => p.score)), previous: mean(before) };
  });

  const weighted = (key: 'score' | 'previous') => {
    const present = themes.filter((t) => t[key] !== null);
    const total = present.reduce((a, t) => a + THEME_WEIGHTS[t.theme], 0);
    return total ? present.reduce((a, t) => a + (t[key] as number) * THEME_WEIGHTS[t.theme], 0) / total : null;
  };
  const score = weighted('score');
  const previous = weighted('previous');
  return { score, previous, trend: trendOf(score, previous), themes, missing: themes.filter((t) => t.score === null).map((t) => t.theme) };
}
