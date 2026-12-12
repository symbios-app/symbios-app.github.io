// Dezelfde periode in dit en eerdere jaren: voor één meetwaarde (de schakelaar "Eerdere jaren" in een grafiek) en
// voor de toestand (een regel in de opbouw van de score). Zie docs/decisions/029-een-tijdkeuze.md.
import { useMemo, type ReactNode } from 'react';
import { samePeriodEarlier, type Period } from '../../../shared/aggregate';
import { addDays, addYears, daysBetween } from '../../../shared/dates';
import { freshness } from '../../../shared/fresh';
import { health, WINDOW_DAYS, type ScoreWindow } from '../../../shared/score';
import TimeChart from '../../charts/TimeChart';
import { differenceUnit, formatDate, formatValue, spanText, startsAtZero, variableAxis } from '../../charts/format';
import { useLocale, useMessages, useScoreAs } from '../../app/preferences';
import type { Series, VariableId } from '../../data/types';
import { SOURCES, VARIABLES } from '../../data/variables';
import { usePlaceReferences } from './references';
import { ChartFrame, DataTable, SourceInfo, StatusBadge, statusOfScore } from '../../ui/components';
import { TONE_OF_VARIABLE } from '../../ui/tones';
import { scoreInput, useScoreSettings } from './useHealth';
import { today } from './useSources';

/** Hoogstens een jaar: "dezelfde vijf jaar per jaar" bestaat niet. */
const MAX_DAYS = 365;

/** Eén meetwaarde in dezelfde periode van elk jaar, als staafjes; `controls` is de bediening van de grafiek. */
export function YearChart({ series, period, controls, subtitle }: { series: Series; period: Period; controls: ReactNode; subtitle?: ReactNode }) {
  const t = useMessages();
  const d = t.dash;
  const locale = useLocale();
  const variable = series.variable;
  const info = VARIABLES[variable];
  const first = series.points[0]?.observed_at ?? '';
  const newest = series.points.at(-1)?.observed_at ?? '';
  const end = period.to > newest ? newest : period.to;
  const days = Math.min(MAX_DAYS, daysBetween(period.from, period.to) + 1);
  const rows = useMemo(() => (end ? samePeriodEarlier(series.points, end, days, info.aggregate, first) : []), [series, end, days, info, first]);

  const name = t.variables[variable].name;
  const unit = series.unit;
  const number = (v: number | null) => (v === null ? '–' : formatValue(v, unit, info.digits, locale));
  const signed = (v: number | null) => (v === null ? '–' : formatValue(v, differenceUnit(unit), info.digits, locale, { sign: true }));
  const span = (from: string, to: string) => spanText(from, to, 'day', locale);
  const current = freshness(series.points, today()).fresh && end === newest;
  const label = (back: number) => (back === 0 ? (current ? d.yearNow : d.yearChosen) : d.yearsAgo(back));
  const title = d.yearTitleOf(name);
  const measured = rows.filter((r) => r.value !== null);

  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      tone={TONE_OF_VARIABLE[variable]}
      controls={controls}
      csv={{
        name: `${variable}-${days}-${end}`,
        rows: [
          // In de eenheid van de bron (°C, mm …), ook als de site °F of inch toont: die staat in de kop.
          [d.yearRow, d.from, d.to, `${info.aggregate === 'sum' ? d.total : d.average}${unit ? ` (${unit})` : ''}`, `${d.yearDiff}${unit ? ` (${differenceUnit(unit)})` : ''}`, d.yearDays, t.data.source],
          ...rows.map((r) => [label(r.back), r.from, r.to, r.value === null ? null : +r.value.toFixed(3), r.diff === null ? null : +r.diff.toFixed(3), r.days,
            SOURCES[series.source].name]),
        ],
      }}
      table={(
        <DataTable
          stack
          caption={title}
          rows={rows}
          rowKey={(r) => String(r.back)}
          columns={[
            { key: 'year', label: d.yearRow, render: (r) => <><b>{label(r.back)}</b><br /><span className="muted small">{span(r.from, r.to)}</span></> },
            { key: 'value', label: info.aggregate === 'sum' ? d.total : d.average, align: 'right', render: (r) => number(r.value) },
            { key: 'diff', label: d.yearDiff, align: 'right', render: (r) => signed(r.diff) },
            { key: 'days', label: d.yearDays, align: 'right', render: (r) => `${r.days} / ${days}` },
          ]}
        />
      )}
      footer={(
        <>
          {!freshness(series.points, today()).fresh && <p className="quiet-note small">{d.yearNotCurrent(formatDate(newest, 'day', locale))}</p>}
          <p className="muted small">{measured.length > 1 ? d.yearSummary(measured.length - 1, span(rows[0].from, rows[0].to)) : d.yearTooFew}</p>
          <SourceInfo source={SOURCES[series.source].name} updated={newest} kind={SOURCES[series.source].kind} />
        </>
      )}
    >
      <TimeChart
        title={title}
        yLabel={variableAxis(t.variables[variable], unit, locale)}
        // Staven beginnen bij 0; waar 0 geen nulpunt is (temperatuur, NAP) punten, anders hangt het beeld af van °C of °F.
        type={startsAtZero(unit) ? 'bar' : 'line'}
        step="year"
        unit={unit}
        digits={info.digits}
        series={[{ id: variable, label: name, slot: 1, points: measured.map((r) => ({ date: `${r.to.slice(0, 4)}-01-01`, value: r.value! })) }]}
        marks={end ? [{ date: `${end.slice(0, 4)}-01-01`, label: label(0) }] : []}
      />
    </ChartFrame>
  );
}

/**
 * De toestand over hetzelfde venster in eerdere jaren, met de gegevens die er toen waren: één regel
 * ("Eerdere jaren: 2025 Goed · 2024 Aandacht …").
 */
export function ScoreYears({ series, until, window, latitude }: {
  series: Partial<Record<VariableId, Series>>; until: string; window: ScoreWindow; latitude?: number;
}) {
  const t = useMessages();
  const scoreAs = useScoreAs();
  const references = usePlaceReferences();
  const settings = useScoreSettings();
  const years = useMemo(() => {
    const { points, options } = scoreInput(series, latitude, references, [], settings);
    const out: { year: string; score: number }[] = [];
    for (let back = 1; back <= 12; back++) {
      const end = addYears(until, -back);
      // Stoppen zodra geen enkele reeks het hele venster meer dekt.
      if (!Object.values(points).some((p) => p.length && p[0].observed_at <= addDays(end, -WINDOW_DAYS[window]))) break;
      const upTo = Object.fromEntries(Object.entries(points).map(([id, p]) => [id, p.filter((x) => x.observed_at <= end)]));
      const members = Object.fromEntries(Object.entries(options.members).map(([id, list]) => [id, list.map((p) => p.filter((x) => x.observed_at <= end))]));
      const score = health(upTo, end, { ...options, members, window }).score;
      if (score !== null) out.push({ year: end.slice(0, 4), score });
    }
    return out;
  }, [series, until, window, latitude, references, settings]);
  if (!years.length) return null;
  return (
    <div className="score-years">
      <h3>{t.dash.scoreYears}</h3>
      <ul>
        {years.map((y) => (
          <li key={y.year}>
            <span className="num">{y.year}</span>
            <StatusBadge status={statusOfScore(y.score)} label={scoreAs === 'score' ? String(Math.round(y.score)) : undefined} />
          </li>
        ))}
      </ul>
    </div>
  );
}
