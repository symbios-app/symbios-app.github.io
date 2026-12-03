// Voorspellen, afwijkingen en verbanden. Alle keuzes staan in de URL.
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { anomalies, pairs, pearson, spearman, strength } from '../../../shared/analysis';
import { MIN_MONTHS, forecast, type Forecast, type ForecastMethod, type Level, type Model } from '../../../shared/forecast';
import { monthStart, monthly, type Month } from '../../../shared/monthly';
import Scatter from '../../charts/Scatter';
import TimeChart from '../../charts/TimeChart';
import { formatDate, formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import type { Series, VariableId } from '../../data/types';
import { SOURCES, VARIABLES, VARIABLE_IDS } from '../../data/variables';
import { ChartFrame, DataTable, EmptyState, Segmented, Select, SourceInfo } from '../../ui/components';
import { PeriodPicker, resolvePeriod, usePeriodParam } from '../../ui/PeriodPicker';
import { addDays } from '../../../shared/dates';
import { HISTORY_START } from '../../data/live/weather';
import { today } from './useSources';

const METHODS: ForecastMethod[] = ['auto', 'seasonalAnomaly', 'seasonalTrend', 'holtWinters', 'movingAverage', 'linear'];
const HORIZONS = [3, 6, 12, 24];
const BASES = ['3', '5', '0'] as const;

/** Maandreeks van een variabele; de jaarreeks (soorten) is hier niet bruikbaar. */
export function monthlyOf(series: Series): Month[] {
  const variable = VARIABLES[series.variable];
  return monthly(series.points, variable.aggregate, today(), variable.frequency === 'month' ? 'month' : 'day');
}

function useParam<T extends string>(key: string, allowed: readonly T[], fallback: T) {
  const [params, setParams] = useSearchParams();
  const raw = params.get(key) as T;
  const value = allowed.includes(raw) ? raw : fallback;
  const set = (next: T) => setParams((previous) => {
    const out = new URLSearchParams(previous);
    if (next === fallback) out.delete(key);
    else out.set(key, next);
    return out;
  }, { replace: true, preventScrollReset: true });
  return [value, set] as const;
}

export default function AnalysisTab({ series }: { series: Partial<Record<VariableId, Series>> }) {
  const t = useMessages();
  const a = t.analysis;
  const locale = useLocale();
  const usable = VARIABLE_IDS.filter((id) => VARIABLES[id].frequency !== 'year' && (series[id]?.points.length ?? 0) > 0);
  const first = usable.includes('temperature') ? 'temperature' : usable[0] ?? 'temperature';
  const [variable, setVariable] = useParam<VariableId>('v', VARIABLE_IDS, first);
  const [method, setMethod] = useParam<ForecastMethod>('methode', METHODS, 'auto');
  const [horizon, setHorizon] = useParam<string>('horizon', HORIZONS.map(String), '12');
  const [base, setBase] = useParam<(typeof BASES)[number]>('basis', BASES, '0');
  const [level, setLevel] = useParam<'80' | '95'>('zekerheid', ['80', '95'], '80');
  const [x, setX] = useParam<VariableId>('x', VARIABLE_IDS, usable.includes('precipitation') ? 'precipitation' : first);
  const [y, setY] = useParam<VariableId>('y', VARIABLE_IDS, usable.includes('groundwater') ? 'groundwater' : usable.includes('soilMoisture') ? 'soilMoisture' : first);
  const [lag, setLag] = useParam<string>('vertraging', ['0', '1', '2', '3', '6'], '0');
  const [season, setSeason] = useParam<'uit' | 'in'>('seizoen', ['uit', 'in'], 'uit');

  const chosen = series[variable];
  const months = useMemo(() => (chosen ? monthlyOf(chosen) : []), [chosen]);
  const training = base === '0' ? months : months.slice(-Number(base) * 12);
  const trainingKey = `${variable}:${training[0]?.month}:${training.length}`;
  const result = useMemo(
    () => (training.length ? forecast(training, method, Number(horizon), Number(level) as Level, ['temperature', 'soilTemperature'].includes(variable) ? undefined : 0) : 'tooShort'),
    // `training` is een nieuw stuk van dezelfde reeks; `trainingKey` zegt wanneer het echt verandert.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trainingKey, method, horizon, level],
  );
  const unusual = useMemo(() => anomalies(months), [months]);

  const xSeries = series[x];
  const ySeries = series[y];
  // Verbanden over een gekozen periode (standaard alles); het seizoen wordt over de hele reeks bepaald.
  const [span, setSpan] = usePeriodParam('tijd-verband');
  const [view, setView] = usePeriodParam('tijd-voorspelling');
  const last = addDays(today(), -1);
  const viewPeriod = useMemo(() => resolvePeriod(view, HISTORY_START, last, 'all'), [view, last]);
  const spanPeriod = useMemo(() => resolvePeriod(span, HISTORY_START, last, 'all'), [span, last]);
  const matched = useMemo(() => {
    if (!xSeries || !ySeries) return [];
    const [from, to] = [spanPeriod.from.slice(0, 7), spanPeriod.to.slice(0, 7)];
    return pairs(monthlyOf(xSeries), monthlyOf(ySeries), Number(lag), season === 'uit').filter((p) => p.month >= from && p.month <= to);
  }, [xSeries, ySeries, lag, season, spanPeriod]);
  const r = matched.length >= 12 ? pearson(matched.map((p) => p.x), matched.map((p) => p.y)) : null;
  const rho = matched.length >= 12 ? spearman(matched.map((p) => p.x), matched.map((p) => p.y)) : null;

  if (!usable.length) return <EmptyState title={a.forecastTitle}>{a.noSeries}</EmptyState>;

  const options = usable.map((id) => ({ value: id, label: t.variables[id].name }));
  const label = (id: VariableId) => `${t.variables[id].name}${VARIABLES[id].unit ? ` (${VARIABLES[id].unit})` : ''}`;
  const info = VARIABLES[variable];
  const number = (v: number, digits = info.digits) => formatNumber(v, digits, locale);
  const unit = info.unit;

  // Hoeveel van het verleden de grafiek toont; de voorspelling rekent altijd met de gekozen gegevens.
  const shownFrom = `${viewPeriod.from.slice(0, 7)}-01`;
  const measured = training.flatMap((m) => (m.value === null || monthStart(m.month) < shownFrom ? [] : [{ date: monthStart(m.month), value: m.value }]));
  const predicted = typeof result === 'string' ? [] : result.points.map((p) => ({ date: monthStart(p.month), value: p.value, low: p.low, high: p.high, error: p.error }));
  const joint = measured.at(-1);
  const lines = [
    { id: 'gemeten', label: a.measured, points: measured },
    ...(predicted.length && joint ? [{ id: 'voorspeld', label: a.predicted, kind: 'forecast' as const, points: [{ ...joint, low: joint.value, high: joint.value }, ...predicted] }] : []),
  ];
  const title = `${label(variable)}: ${a.methods[method]}`;
  const round = (v: number) => +v.toFixed(info.digits + 2);

  return (
    <div className="page">
      <section className="section" aria-labelledby="voorspelling">
        <h2 id="voorspelling">{a.forecastTitle}</h2>
        <p className="muted">{a.forecastText}</p>
        <div className="row controls">
          <Select<VariableId> label={a.variable} value={variable} onChange={setVariable} options={options} />
          <Select<ForecastMethod> label={a.method} value={method} onChange={setMethod} options={METHODS.map((m) => ({ value: m, label: a.methods[m] }))} />
          <Select label={a.horizon} value={horizon} onChange={setHorizon} options={HORIZONS.map((h) => ({ value: String(h), label: a.months(h) }))} />
          <Select<(typeof BASES)[number]> label={a.base} value={base} onChange={setBase} options={BASES.map((b) => ({ value: b, label: b === '0' ? a.allData : a.years(Number(b)) }))} />
          <div className="field">
            <span>{a.confidence}</span>
            <Segmented<'80' | '95'> label={a.confidence} value={level} onChange={setLevel} options={[{ value: '80', label: '80%' }, { value: '95', label: '95%' }]} />
          </div>
        </div>
        <p className="muted small">
          {a.methodAbout[method]}
          {typeof result !== 'string' && result.weights && <> {a.mix(mixOf(result.weights).map(([m, share]) => `${a.methods[m]} ${Math.round(share * 100)}%`).join(', '))}</>}
        </p>
        {!chosen?.points.length ? <EmptyState title={t.variables[variable].name}>{a.noSeries}</EmptyState> : (
          <ChartFrame
            title={title}
            controls={<PeriodPicker value={view} onChange={setView} period={viewPeriod} first={HISTORY_START} last={last} about={title} ranges={['year', '5year', 'all']} fallback="all" />}
            csv={{
              name: `voorspelling-${variable}`,
              rows: [
                [a.month, a.measured, a.predicted, a.lower, a.upper, a.expectedError],
                ...measured.map((p) => [p.date.slice(0, 7), round(p.value), '', '', '', '']),
                ...predicted.map((p) => [p.date.slice(0, 7), '', round(p.value), round(p.low), round(p.high), p.error === null ? '' : round(p.error)]),
              ],
            }}
            table={predicted.length ? (
              <DataTable
                caption={title}
                rows={predicted}
                rowKey={(p) => p.date}
                columns={[
                  { key: 'month', label: a.month, render: (p) => formatDate(p.date, 'month', locale) },
                  { key: 'value', label: a.predicted, align: 'right', render: (p) => number(p.value) },
                  { key: 'low', label: a.lower, align: 'right', render: (p) => number(p.low) },
                  { key: 'high', label: a.upper, align: 'right', render: (p) => number(p.high) },
                  { key: 'error', label: a.expectedError, align: 'right', render: (p) => (p.error === null ? '–' : `± ${number(p.error, info.digits + 1)}`) },
                ]}
              />
            ) : undefined}
            footer={(
              <>
                <ul className="legend">
                  <li><svg width="26" height="8" aria-hidden="true"><line x1="0" y1="4" x2="26" y2="4" className="legend-line" /></svg>{a.measured}</li>
                  <li><svg width="26" height="8" aria-hidden="true"><line x1="0" y1="4" x2="26" y2="4" className="legend-line dashed" /></svg>{a.predicted} ({level}%)</li>
                </ul>
                {typeof result !== 'string' && <Accuracy result={result} format={(v) => `${number(v, info.digits + 1)} ${unit}`.trim()} />}
                {chosen && <SourceInfo source={SOURCES[chosen.source].name} url={SOURCES[chosen.source].url} updated={chosen.points.at(-1)?.observed_at} tier={chosen.confidence_tier} />}
              </>
            )}
          >
            {typeof result === 'string' && (
              <p className="notice" role="status">{result === 'tooShort' ? a.tooShort(MIN_MONTHS[method], training.filter((m) => m.value !== null).length) : a.tooManyGaps}</p>
            )}
            <TimeChart
              title={title}
              series={lines}
              step="month"
              unit={unit}
              digits={info.digits}
              anomalies={unusual.map((u) => ({ date: monthStart(u.month), value: u.value })).filter((u) => u.date >= (measured[0]?.date ?? ''))}
              height={320}
            />
          </ChartFrame>
        )}
      </section>

      <section className="section" aria-labelledby="afwijkingen">
        <h2 id="afwijkingen">{a.anomalyTitle}: {t.variables[variable].name}</h2>
        <p className="muted">{a.anomalyText}</p>
        {unusual.length ? (
          <DataTable
            caption={a.anomalyTitle}
            rows={[...unusual].reverse()}
            rowKey={(u) => u.month}
            columns={[
              { key: 'month', label: a.month, render: (u) => formatDate(monthStart(u.month), 'month', locale) },
              { key: 'value', label: a.measured, align: 'right', render: (u) => `${number(u.value)} ${unit}` },
              { key: 'normal', label: a.normal, align: 'right', render: (u) => `${number(u.normal)} ${unit}` },
              { key: 'score', label: 'z', align: 'right', render: (u) => `${u.score > 0 ? '+' : ''}${formatNumber(u.score, 1, locale)}` },
            ]}
          />
        ) : <p className="muted">{a.noAnomalies}</p>}
      </section>

      <section className="section" aria-labelledby="verbanden">
        <h2 id="verbanden">{a.correlationTitle}</h2>
        <p className="muted">{a.correlationText}</p>
        <div className="row controls">
          <Select<VariableId> label={a.first} value={x} onChange={setX} options={options} />
          <Select<VariableId> label={a.second} value={y} onChange={setY} options={options} />
          <Select label={a.lag} value={lag} onChange={setLag} options={['0', '1', '2', '3', '6'].map((v) => ({ value: v, label: v === '0' ? a.noLag : a.lagMonths(Number(v)) }))} />
          <label className="check">
            <input type="checkbox" checked={season === 'uit'} onChange={(e) => setSeason(e.target.checked ? 'uit' : 'in')} />
            {a.deseason}
          </label>
          <PeriodPicker value={span} onChange={setSpan} period={spanPeriod} first={HISTORY_START} last={last} about={a.correlationTitle}
            ranges={['year', '5year', 'all', 'custom']} fallback="all" />
        </div>
        {r === null ? <p className="muted">{a.tooFewPairs}</p> : (
          <div className="card">
            <dl className="stats-line">
              <div><dt>{a.pearson}</dt><dd className="num">{formatNumber(r, 2, locale)}</dd></div>
              <div><dt>{a.spearman}</dt><dd className="num">{rho === null ? '–' : formatNumber(rho, 2, locale)}</dd></div>
              <div><dt>{a.pairs}</dt><dd className="num">{matched.length}</dd></div>
            </dl>
            <p><strong>{a.strength[strength(r)]}</strong>{strength(r) !== 'none' && `, ${a.direction[r > 0 ? 'up' : 'down']}`}.</p>
            <div className="scatterbox">
              <Scatter points={matched} xLabel={season === 'uit' ? a.deviationOf(label(x)) : label(x)} yLabel={season === 'uit' ? a.deviationOf(label(y)) : label(y)} />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/** De aandelen van de methoden bij 'automatisch', grootste eerst; wat geen rol speelt valt weg. */
const mixOf = (weights: Partial<Record<Model, number>>) =>
  (Object.entries(weights) as [Model, number][]).filter(([, share]) => share >= 0.005).sort(([, x], [, y]) => y - x);

/** Hoe nauwkeurig de voorspelling bij de toets was, en of ze iets toevoegt aan het gemiddelde van de kalendermaand. */
function Accuracy({ result, format }: { result: Forecast; format: (v: number) => string }) {
  const a = useMessages().analysis;
  const e = result.evaluation;
  if (!e) return <p className="muted small">{a.noBacktest}</p>;
  const pct = e.skill === null ? null : Math.round(Math.abs(e.skill) * 100);
  const verdict = e.skill === null || pct === null ? null : e.skill >= 0.05 ? a.skillBetter(pct) : e.skill > -0.05 ? a.skillSame : `${a.skillWorse(pct)}${result.method === 'auto' ? '' : ` ${a.tryAuto}`}`;
  return <p className="muted small">{a.evaluation(e.origins, format(e.overall))}{verdict && <> {verdict}</>}</p>;
}
