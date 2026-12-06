// Dezelfde dag, week, maand of hetzelfde jaar in dit en eerdere jaren naast elkaar, met de toestandsscore
// van elk jaar over hetzelfde venster.
import { useMemo } from 'react';
import { samePeriodEarlier } from '../../../shared/aggregate';
import { freshness } from '../../../shared/fresh';
import { health, SCORE_WINDOWS, WINDOW_DAYS, type ScoreWindow } from '../../../shared/score';
import TimeChart from '../../charts/TimeChart';
import { differenceUnit, formatDate, formatValue, spanText, variableAxis } from '../../charts/format';
import { useLocale, useMessages, useScoreAs } from '../../app/preferences';
import type { Series, VariableId } from '../../data/types';
import { SOURCES, VARIABLES } from '../../data/variables';
import { usePlaceReferences } from './references';
import { ChartFrame, DataTable, Segmented, Select, SourceInfo, StatusBadge, statusOfScore } from '../../ui/components';
import { scoreInput } from './useHealth';
import { today } from './useSources';

export type YearCompareState = { variable: string; window: ScoreWindow; end: string };

export default function YearCompare({ series, options, state, onChange, withScore, latitude }: {
  series: Partial<Record<VariableId, Series>>;
  /** Breedtegraad van het gebied: op het zuidelijk halfrond liggen de seizoenen anders. */
  latitude?: number;
  /** Welke variabelen hier te kiezen zijn (alleen dagwaarden). */
  options: VariableId[];
  state: YearCompareState;
  onChange: (part: Partial<YearCompareState>) => void;
  /** Ook de toestandsscore per jaar tonen (op het overzicht). */
  withScore?: boolean;
}) {
  const t = useMessages();
  const d = t.dash;
  const scoreAs = useScoreAs();
  // Echte waarde: per jaar het oordeel (goed, aandacht, slecht); score: het getal.
  const scoreLabel = scoreAs === 'score' ? d.scoreTitle : d.conditionTitle;
  const scoreText = (score: number | null | undefined) => (score === null || score === undefined ? null : scoreAs === 'score' ? Math.round(score) : t.status[statusOfScore(score)]);
  const locale = useLocale();
  const available = options.filter((id) => series[id]?.points.length);
  const variable = (available as string[]).includes(state.variable) ? (state.variable as VariableId) : available[0];
  const chosen = variable ? series[variable] : undefined;
  const first = chosen?.points[0]?.observed_at ?? '';
  const newest = chosen?.points.at(-1)?.observed_at ?? '';
  const end = state.end && state.end >= first && state.end <= newest ? state.end : newest;
  const info = variable ? VARIABLES[variable] : null;
  const days = WINDOW_DAYS[state.window];

  const rows = useMemo(
    () => (chosen && info && end ? samePeriodEarlier(chosen.points, end, days, info.aggregate, first) : []),
    [chosen, info, end, days, first],
  );

  // De toestandsscore van elk jaar over hetzelfde venster (met de gegevens die er toen waren).
  const references = usePlaceReferences();
  const scores = useMemo(() => {
    if (!withScore || !rows.length) return [];
    const { points, options: scoreOptions } = scoreInput(series, latitude, references);
    return rows.map((r) => {
      const until = r.to;
      const upTo = Object.fromEntries(Object.entries(points).map(([id, p]) => [id, p.filter((x) => x.observed_at <= until)]));
      return health(upTo, until, { ...scoreOptions, window: state.window }).score;
    });
  }, [withScore, rows, series, state.window, latitude, references]);

  if (!variable || !chosen || !info) return null;
  const name = t.variables[variable].name;
  const unit = chosen.unit;
  const number = (v: number | null) => (v === null ? '–' : formatValue(v, unit, info.digits, locale));
  const signed = (v: number | null) => (v === null ? '–' : formatValue(v, differenceUnit(unit), info.digits, locale, { sign: true }));
  const span = (from: string, to: string) => spanText(from, to, 'day', locale);
  const current = freshness(chosen.points, today()).fresh && end === newest;
  const label = (back: number) => (back === 0 ? (current ? d.yearNow : d.yearChosen) : d.yearsAgo(back));
  const title = d.yearTitleOf(name, d.windows[state.window].toLowerCase());
  const measured = rows.filter((r) => r.value !== null);

  return (
    <section className="section" aria-labelledby={`jaren-${options[0]}`}>
      <h2 id={`jaren-${options[0]}`}>{d.yearTitle}</h2>
      <div className="row envmap-controls">
        <Select<VariableId> label={d.variable} value={variable} onChange={(v) => onChange({ variable: v })}
          options={available.map((id) => ({ value: id, label: t.variables[id].name }))} />
        <Segmented<ScoreWindow> label={d.yearWindow} value={state.window} onChange={(w) => onChange({ window: w })}
          options={SCORE_WINDOWS.map((w) => ({ value: w, label: d.windows[w] }))} />
        <label className="field">
          <span>{d.yearEnd}</span>
          <input className="input" type="date" min={first} max={newest} value={end} onChange={(e) => e.target.value && onChange({ end: e.target.value })} />
        </label>
      </div>
      <ChartFrame
        title={title}
        csv={{
          name: `${variable}-${state.window}-${end}`,
          rows: [
            [d.yearRow, d.from, d.to, info.aggregate === 'sum' ? d.total : d.average, d.yearDiff, d.yearDays, ...(withScore ? [scoreLabel] : []), t.data.source],
            ...rows.map((r, i) => [label(r.back), r.from, r.to, r.value === null ? null : +r.value.toFixed(3), r.diff === null ? null : +r.diff.toFixed(3), r.days,
              ...(withScore ? [scoreText(scores[i])] : []), SOURCES[chosen.source].name]),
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
              ...(withScore ? [{
                key: 'score', label: scoreLabel, align: 'right' as const,
                render: (r: (typeof rows)[number]) => {
                  const score = scores[r.back];
                  return score === null || score === undefined ? '–' : <StatusBadge status={statusOfScore(score)} label={scoreAs === 'score' ? String(Math.round(score)) : undefined} />;
                },
              }] : []),
            ]}
          />
        )}
        footer={(
          <>
            {!freshness(chosen.points, today()).fresh && <p className="quiet-note small">{d.yearNotCurrent(formatDate(newest, 'day', locale))}</p>}
            <p className="muted small">{measured.length > 1 ? d.yearSummary(measured.length - 1, span(rows[0].from, rows[0].to)) : d.yearTooFew}</p>
            <SourceInfo source={SOURCES[chosen.source].name} updated={newest} kind={SOURCES[chosen.source].kind} />
          </>
        )}
      >
        <TimeChart
          title={title}
          yLabel={variableAxis(t.variables[variable], unit, locale)}
          type="bar"
          step="year"
          unit={unit}
          digits={info.digits}
          series={[{ id: variable, label: name, slot: 1, points: measured.map((r) => ({ date: `${r.to.slice(0, 4)}-01-01`, value: r.value! })) }]}
          marks={[{ date: `${end.slice(0, 4)}-01-01`, label: label(0) }]}
        />
      </ChartFrame>
    </section>
  );
}

/** Variabelen met dagwaarden (de enige die per dag of week te vergelijken zijn). */
export const dailyVariables = (ids: VariableId[]) => ids.filter((id) => VARIABLES[id].frequency === 'day');
