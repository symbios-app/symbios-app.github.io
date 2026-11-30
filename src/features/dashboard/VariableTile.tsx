import { aggregate, previousPeriod, stepFor, usableStep, within, type Period } from '../../../shared/aggregate';
import { mean, trendOf, valueScore } from '../../../shared/score';
import Sparkline from '../../charts/Sparkline';
import { formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import type { Series } from '../../data/types';
import { VARIABLES } from '../../data/variables';
import { KpiTile, statusOfScore, type Trend } from '../../ui/components';
import { guidelineOf } from './VariableChart';

/** Samenvatting van een meetwaarde in de periode, vergeleken met de even lange periode ervoor. */
export function summarise(series: Series, period: Period) {
  const variable = VARIABLES[series.variable];
  const value = (p: Period) => {
    const points = within(series.points, p).filter((x) => x.status !== 'suspect').map((x) => x.value);
    if (!points.length) return null;
    return variable.aggregate === 'sum' ? points.reduce((a, b) => a + b, 0) : mean(points);
  };
  const current = value(period);
  const earlier = previousPeriod(period);
  // Alleen vergelijken als de eerdere periode volledig gemeten kon zijn.
  const before = series.points.length && earlier.from >= series.points[0].observed_at ? value(earlier) : null;
  let trend: Trend | undefined;
  if (current !== null && before !== null) {
    trend = trendOf(current, before, Math.max(Math.abs(before) * 0.02, 10 ** -variable.digits)) ?? undefined;
  }
  return { value: current, previous: before, change: current !== null && before !== null ? current - before : null, trend };
}

export default function VariableTile({ series, period }: { series: Series; period: Period }) {
  const t = useMessages();
  const locale = useLocale();
  const variable = VARIABLES[series.variable];
  // Een jaarwaarde laat zich niet per week of maand samenvatten: dan het laatste jaar tonen.
  const yearly = variable.frequency === 'year';
  const latest = series.points.at(-1);
  const summary = yearly
    ? { value: latest?.value ?? null, change: null, trend: undefined }
    : summarise(series, variable.frequency === 'month' ? { from: `${period.from.slice(0, 7)}-01`, to: period.to } : period);
  const { value, change, trend } = summary;
  const step = variable.frequency === 'year' ? 'year' : usableStep(stepFor(period), period, variable.frequency);
  const spark = aggregate(yearly ? series.points : within(series.points, period), step, variable.aggregate).map((b) => b.value);
  const guideline = guidelineOf(series.variable);

  return (
    <KpiTile
      label={yearly && latest ? `${t.variables[series.variable].name} (${latest.observed_at.slice(0, 4)})` : t.variables[series.variable].name}
      value={value === null ? '–' : formatNumber(value, variable.digits, locale)}
      unit={series.unit}
      trend={trend}
      trendDetail={trend && change !== null ? `${change > 0 ? '+' : ''}${formatNumber(change, variable.digits, locale)}` : undefined}
      status={guideline && value !== null ? statusOfScore(valueScore(value, guideline)) : undefined}
    >
      <Sparkline values={spark} />
    </KpiTile>
  );
}
