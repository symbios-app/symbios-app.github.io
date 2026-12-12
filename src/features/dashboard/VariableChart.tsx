// Eén meetwaarde: grafiek, tabel, advieswaarde, maatregelen en herkomst. Standaard over de periode die bovenaan de pagina
// gekozen is; een eigen periode heet "Aangepast". "Eerdere jaren" zet dezelfde periode van elk jaar naast elkaar.
import { useMemo } from 'react';
import { aggregate, usableStep, within, type Period } from '../../../shared/aggregate';
import { freshness } from '../../../shared/fresh';
import TimeChart from '../../charts/TimeChart';
import { formatDate, formatNumber, formatValue, spanText, unitText, variableAxis } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import type { StationAir } from '../../data/live/luchtmeetnet';
import type { Measure, Series } from '../../data/types';
import { SOURCES, VARIABLES } from '../../data/variables';
import { ChartFrame, DataTable, Detail, SourceInfo } from '../../ui/components';
import { PeriodPicker, chartRange, resolvePeriod, usePeriodParam } from '../../ui/PeriodPicker';
import { TONE_OF_VARIABLE } from '../../ui/tones';
import { addDays } from '../../../shared/dates';
import { HISTORY_START } from '../../data/live/weather';
import { chartRangeOf, type DashboardState } from './useDashboardState';
import { today } from './useSources';
import { useGuideline } from './references';
import { useShownSeries } from './shownSeries';
import { useDefaults } from '../../data/local';
import { YearChart } from './YearCompare';


/**
 * `station`: gemeten bij een meetstation (lucht), als tweede lijn naast het model; telt nergens mee. `global`: de periode
 * die bovenaan gekozen is (bij Eigen de data zelf). `onYears`: de schakelaar "Eerdere jaren" aan of uit.
 */
export default function VariableChart({ series: given, state, global, measures, station, stationFailed = false, onYears }: {
  series: Series; state: DashboardState; global: Period; measures: Measure[]; station?: StationAir; stationFailed?: boolean;
  onYears: (on: boolean) => void;
}) {
  // Grondwater als diepte onder maaiveld of als stand t.o.v. NAP (Instellingen → Eenheden).
  const { series, missingGround } = useShownSeries(given);
  const t = useMessages();
  const locale = useLocale();
  const variable = VARIABLES[series.variable];
  const info = t.variables[series.variable];
  const source = SOURCES[series.source];
  // Zonder eigen keuze de periode van bovenaan (een maand- of jaarreeks minstens een jaar of alles).
  const [own, setOwn] = usePeriodParam(`tijd-${series.variable}`);
  const last = addDays(today(), -1);
  const custom = state.time === 'custom' && variable.frequency === 'day';
  const fallback = custom ? 'custom' : chartRange(chartRangeOf(state.time === 'custom' ? 'year' : state.time), variable.frequency);
  const period = useMemo(() => resolvePeriod(own, HISTORY_START, last, custom ? global : fallback), [own, last, custom, global, fallback]);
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
  // Uit te zetten onder Instellingen → Grafieken, net als de lijn van een meetstation.
  const lines = useDefaults();
  const coming = lines.outlook && step === 'day' && period.to >= last && series.outlook?.length ? series.outlook : [];
  // De stationsmeting beslaat alleen de laatste weken: per dag of per week, anders zou een maand half gevuld zijn.
  const measured = useMemo(() => (lines.stations && station && (step === 'day' || step === 'week') ? aggregate(within(station.points, wide), step, 'mean') : []),
    [lines.stations, station, step, wide]);
  const measuredAt = new Map(measured.map((b) => [b.date, b.value]));
  // Soorten per jaar: hoeveel er naar schatting minstens zijn (Chao1), als stippellijn bij de staven.
  const estimated = useMemo(() => (series.estimate ? within(series.estimate, wide) : []), [series, wide]);
  const estimatedAt = new Map(estimated.map((p) => [p.observed_at, p.value]));
  const rows = [
    ...coming.map((p) => ({ date: p.observed_at, value: p.value, min: p.value, max: p.value, n: 1, coming: true })).reverse(),
    ...[...buckets].reverse().map((b) => ({ ...b, coming: false })),
  ];
  const guideline = useGuideline(series.variable);
  const title = `${info.name}${series.unit ? ` (${unitText(series.unit, locale)})` : ''}`;
  const number = (v: number) => formatValue(v, series.unit, variable.digits, locale);
  // Welke dagen de grafiek echt laat zien: van de eerste tot de laatste meting in de periode, niet de gekozen periode.
  const shownDays = inPeriod.length ? { from: inPeriod[0].observed_at, to: inPeriod.at(-1)!.observed_at } : undefined;
  const shown = !buckets.length || !shownDays ? undefined
    : step === 'month' || step === 'year' ? spanText(buckets[0].date, buckets.at(-1)!.date, step, locale)
      : spanText(shownDays.from < period.from ? period.from : shownDays.from, shownDays.to, 'day', locale);
  const fresh = variable.frequency === 'day' ? freshness(series.points, today()) : null;
  // Dezelfde periode in eerdere jaren kan alleen met dagwaarden.
  const years = state.years && variable.frequency === 'day';
  const controls = (
    <>
      <PeriodPicker value={own} onChange={setOwn} period={period} first={HISTORY_START} last={last} about={title} fallback={fallback} span={false}
        reset={t.dash.times[fallback]} />
      {variable.frequency === 'day' && (
        <button type="button" className="button button-ghost" aria-pressed={years} onClick={() => onYears(!years)}>{t.dash.yearsToggle}</button>
      )}
    </>
  );
  if (years) return <YearChart series={series} period={period} controls={controls} subtitle={spanText(period.from, period.to, 'day', locale)} />;

  return (
    <ChartFrame
      title={title}
      subtitle={shown ?? spanText(period.from, period.to, 'day', locale)}
      tone={TONE_OF_VARIABLE[series.variable]}
      controls={controls}
      csv={{
        name: `${series.variable}-${period.from}-${period.to}`,
        rows: [
          // In de eenheid van de bron (°C, km/u, mm), ook als de site °F of inch toont: die staat in de kop. Grondwater zoals
          // getoond (diepte of NAP).
          [t.dash.date, `${variable.aggregate === 'sum' ? t.dash.total : t.dash.average}${series.unit ? ` (${series.unit})` : ''}`, 'min', 'max', 'n', t.data.source,
            ...(measured.length ? [t.dash.stationLine(station!.name)] : []), ...(estimated.length ? [t.dash.estimateLine] : [])],
          ...buckets.map((b) => [b.date, +b.value.toFixed(3), +b.min.toFixed(3), +b.max.toFixed(3), b.n, source.name,
            ...(measured.length ? [measuredAt.has(b.date) ? +measuredAt.get(b.date)!.toFixed(3) : ''] : []),
            ...(estimated.length ? [estimatedAt.get(b.date) ?? ''] : [])]),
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
              { key: 'date', label: t.dash.date, render: (b) => (b.coming ? `${formatDate(b.date, 'day', locale)} (${t.dash.outlookLine.toLowerCase()})` : formatDate(b.date, step, locale, shownDays)) },
              { key: 'value', label: variable.aggregate === 'sum' ? t.dash.total : t.dash.average, align: 'right', render: (b) => number(b.value) },
              { key: 'min', label: 'Min', align: 'right', render: (b) => number(b.min) },
              { key: 'max', label: 'Max', align: 'right', render: (b) => number(b.max) },
              ...(measured.length ? [{
                key: 'station', label: t.dash.stationLine(station!.name), align: 'right' as const,
                render: (b: { date: string }) => (measuredAt.has(b.date) ? number(measuredAt.get(b.date)!) : ''),
              }] : []),
              ...(estimated.length ? [{
                key: 'estimate', label: t.dash.estimateLine, align: 'right' as const,
                render: (b: { date: string }) => (estimatedAt.has(b.date) ? number(estimatedAt.get(b.date)!) : ''),
              }] : []),
            ]}
          />
        </div>
      )}
      footer={(
        <>
          {measured.length > 0 && (
            <ul className="legend">
              <li><svg width="26" height="8" aria-hidden="true"><line x1="0" y1="4" x2="26" y2="4" stroke="var(--tone, var(--primary))" strokeWidth="2" /></svg>{t.dash.modelLine} ({source.name})</li>
              <li><svg width="26" height="8" aria-hidden="true"><line x1="0" y1="4" x2="26" y2="4" stroke="var(--series-2)" strokeWidth="2" strokeDasharray="9 3" /></svg>{t.dash.stationLine(station!.name)}</li>
            </ul>
          )}
          {estimated.length > 0 && (
            <ul className="legend">
              <li><svg width="12" height="10" aria-hidden="true"><rect width="12" height="10" rx="2" fill="var(--tone, var(--primary))" opacity="0.85" /></svg>{t.dash.reportedLine}</li>
              <li><svg width="26" height="8" aria-hidden="true"><line x1="0" y1="4" x2="26" y2="4" stroke="var(--tone, var(--primary))" strokeWidth="2.5" strokeDasharray="1.5 4" /></svg>{t.dash.estimateLine}</li>
            </ul>
          )}
          {stationFailed && <p className="quiet-note small">{t.dash.stationFailed}</p>}
          {fresh && !fresh.fresh && fresh.latest && <p className="quiet-note small">{t.dash.notCurrentChart(formatDate(fresh.latest, 'day', locale))}</p>}
          <p className="muted small">
            {/* Als stand t.o.v. NAP geldt de uitleg over de diepte niet; dan zegt levelNote wat het getal is. */}
            {series.unit === 'm NAP' && series.ground !== undefined ? t.dash.levelNote(formatValue(series.ground, 'm NAP', 2, locale)) : info.about}
            {guideline?.max !== undefined && ` ${t.dash.guideline}: ${t.dash.atMost(formatValue(guideline.max, series.unit, Number.isInteger(guideline.max) ? 0 : 1, locale))}.`}
            {series.variable === 'groundwater' && series.note && ` ${series.note}.`}
            {missingGround && ` ${t.dash.noGround}`}
            {series.provisionalFrom && ` ${t.dash.provisional(formatDate(series.provisionalFrom, 'day', locale))}.`}
          </p>
          <SourceInfo source={source.name} url={source.url} updated={series.points.at(-1)?.observed_at} kind={source.kind} />
          {measured.length > 0 && (
            <>
              <Detail><p className="muted small">{t.dash.stationNote(station!.km ? formatNumber(station!.km, 1, locale) : null)}</p></Detail>
              <SourceInfo source={SOURCES[station!.source ?? 'luchtmeetnet'].name} url={SOURCES[station!.source ?? 'luchtmeetnet'].url} updated={station!.points.at(-1)?.observed_at} kind="measurements" />
            </>
          )}
        </>
      )}
    >
      <TimeChart
        title={title}
        yLabel={variableAxis(info, series.unit, locale)}
        within={shownDays}
        series={[
          { id: series.variable, label: info.name, points: buckets.map((b) => ({ date: b.date, value: b.value })) },
          ...(measured.length ? [{
            id: 'station', label: t.dash.stationLine(station!.name), slot: 2 as const,
            points: measured.map((b) => ({ date: b.date, value: b.value })),
          }] : []),
          ...(estimated.length ? [{
            id: 'schatting', label: t.dash.estimateLine, kind: 'computed' as const,
            points: estimated.map((p) => ({ date: p.observed_at, value: p.value })),
          }] : []),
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
