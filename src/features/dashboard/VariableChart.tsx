// Eén meetwaarde: grafiek, tabel, advieswaarde, maatregelen en herkomst.
import { useMemo } from 'react';
import { aggregate, usableStep, within } from '../../../shared/aggregate';
import { freshness } from '../../../shared/fresh';
import { INDICATORS } from '../../../shared/score';
import TimeChart from '../../charts/TimeChart';
import { formatDate, formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import type { Measure, Series, VariableId } from '../../data/types';
import { SOURCES, VARIABLES } from '../../data/variables';
import { ChartFrame, DataTable, SourceInfo } from '../../ui/components';
import { PeriodPicker, chartRange, resolvePeriod, usePeriodParam } from '../../ui/PeriodPicker';
import { useDefaults } from '../../data/local';
import { TONE_OF_VARIABLE } from '../../ui/tones';
import { addDays } from '../../../shared/dates';
import { HISTORY_START } from '../../data/live/weather';
import type { DashboardState } from './useDashboardState';
import { today } from './useSources';

/** De advies- of kritische waarde van een variabele, als die er is. */
export function guidelineOf(variable: VariableId) {
  const indicator = INDICATORS.find((i) => i.variable === variable);
  return indicator?.method === 'norm' ? indicator.reference : null;
}

export default function VariableChart({ series, state, measures }: {
  series: Series; state: DashboardState; measures: Measure[];
}) {
  const t = useMessages();
  const locale = useLocale();
  const variable = VARIABLES[series.variable];
  const info = t.variables[series.variable];
  const source = SOURCES[series.source];
  // Elke grafiek heeft een eigen periode; zonder keuze de standaard (een maand- of jaarreeks minstens een jaar of alles).
  const [own, setOwn] = usePeriodParam(`tijd-${series.variable}`);
  const last = addDays(today(), -1);
  const fallback = chartRange(useDefaults().chart, variable.frequency);
  const period = useMemo(() => resolvePeriod(own, HISTORY_START, last, fallback), [own, last, fallback]);
  const step = variable.frequency === 'year' ? 'year' : usableStep(state.step, period, variable.frequency);

  // Maand- en jaarwaarden dragen de eerste dag als datum: de periode ruim genoeg nemen om ze te vangen.
  const wide = useMemo(() => ({
    from: variable.frequency === 'year' ? `${period.from.slice(0, 4)}-01-01` : variable.frequency === 'month' ? `${period.from.slice(0, 7)}-01` : period.from,
    to: period.to,
  }), [period, variable]);
  const inPeriod = useMemo(() => within(series.points, wide), [series, wide]);
  const buckets = useMemo(() => aggregate(inPeriod, step, variable.aggregate), [inPeriod, step, variable]);
  const marks = state.measures
    ? measures.filter((m) => m.date >= period.from && m.date <= period.to).map((m) => ({ date: m.date, label: t.measureKinds[m.kind] }))
    : [];
  // De komende dagen uit de weersverwachting, als stippellijn achter de metingen: alleen per dag en als de grafiek
  // tot de laatste dag loopt. Een verwachting is geen meting en telt nergens mee.
  const coming = step === 'day' && period.to >= last && series.outlook?.length ? series.outlook : [];
  const rows = [
    ...coming.map((p) => ({ date: p.observed_at, value: p.value, min: p.value, max: p.value, n: 1, coming: true })).reverse(),
    ...[...buckets].reverse().map((b) => ({ ...b, coming: false })),
  ];
  const guideline = guidelineOf(series.variable);
  const title = `${info.name}${series.unit ? ` (${series.unit})` : ''}`;
  const number = (v: number) => formatNumber(v, variable.digits, locale);
  const fresh = variable.frequency === 'day' ? freshness(series.points, today()) : null;

  return (
    <ChartFrame
      title={title}
      tone={TONE_OF_VARIABLE[series.variable]}
      controls={<PeriodPicker value={own} onChange={setOwn} period={period} first={HISTORY_START} last={last} about={title} fallback={fallback} />}
      csv={{
        name: `${series.variable}-${period.from}-${period.to}`,
        rows: [
          [t.dash.date, variable.aggregate === 'sum' ? t.dash.total : t.dash.average, 'min', 'max', 'n', t.data.source],
          ...buckets.map((b) => [b.date, +b.value.toFixed(3), +b.min.toFixed(3), +b.max.toFixed(3), b.n, source.name]),
          ...coming.map((p) => [p.observed_at, +p.value.toFixed(3), '', '', '', `${source.name} (${t.dash.outlookLine.toLowerCase()})`]),
        ],
      }}
      table={(
        <div className="tall">
          <DataTable
            caption={title}
            rows={rows}
            rowKey={(b) => b.date}
            columns={[
              { key: 'date', label: t.dash.date, render: (b) => (b.coming ? `${formatDate(b.date, step, locale)} (${t.dash.outlookLine.toLowerCase()})` : formatDate(b.date, step, locale)) },
              { key: 'value', label: variable.aggregate === 'sum' ? t.dash.total : t.dash.average, align: 'right', render: (b) => number(b.value) },
              { key: 'min', label: 'Min', align: 'right', render: (b) => number(b.min) },
              { key: 'max', label: 'Max', align: 'right', render: (b) => number(b.max) },
            ]}
          />
        </div>
      )}
      footer={(
        <>
          {fresh && !fresh.fresh && fresh.latest && <p className="quiet-note small">{t.dash.notCurrentChart(formatDate(fresh.latest, 'day', locale))}</p>}
          <p className="muted small">
            {info.about}
            {guideline?.max !== undefined && ` ${t.dash.guideline}: ${t.dash.atMost(`${guideline.max} ${series.unit}`)}.`}
            {series.variable === 'groundwater' && series.note && ` ${series.note}.`}
            {series.provisionalFrom && ` ${t.dash.provisional(formatDate(series.provisionalFrom, 'day', locale))}.`}
          </p>
          <SourceInfo source={source.name} url={source.url} updated={series.points.at(-1)?.observed_at} tier={series.confidence_tier} />
        </>
      )}
    >
      <TimeChart
        title={title}
        series={[
          { id: series.variable, label: info.name, points: buckets.map((b) => ({ date: b.date, value: b.value })) },
          ...(coming.length ? [{
            id: 'verwachting', label: t.dash.outlookLine, kind: 'forecast' as const,
            points: [...buckets.slice(-1).map((b) => ({ date: b.date, value: b.value })), ...coming.map((p) => ({ date: p.observed_at, value: p.value }))],
          }] : []),
        ]}
        step={step}
        unit={series.unit}
        digits={variable.digits}
        type={variable.aggregate === 'sum' || variable.frequency === 'year' ? 'bar' : 'line'}
        reference={state.reference ? guideline : null}
        marks={marks}
      />
    </ChartFrame>
  );
}
