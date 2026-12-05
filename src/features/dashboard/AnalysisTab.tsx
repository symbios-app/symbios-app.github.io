// Voorspellen, afwijkingen en verbanden, voor de meetwaarden van de bronnen en voor eigen metingen (uploads).
// Is een reeks te kort om te voorspellen, dan worden eerdere maanden berekend uit het verband met weer, bodem en
// lucht, maar alleen als dat verband een eerlijke toets doorstaat. Alle keuzes staan in de URL.
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { anomalies, pairs, pearson, spearman, strength } from '../../../shared/analysis';
import { MIN_MONTHS, forecast, type Forecast, type ForecastMethod, type Level, type Model } from '../../../shared/forecast';
import { monthStart, monthly, partialAhead, partialMonths, type Month } from '../../../shared/monthly';
import type { Method, RawPoint } from '../../../shared/aggregate';
import { MIN_OVERLAP, MIN_R2, rebuild, relate } from '../../../shared/reconstruct';
import Scatter from '../../charts/Scatter';
import TimeChart from '../../charts/TimeChart';
import { formatDate, formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { uploads, useDefaults } from '../../data/local';
import type { Series, VariableId } from '../../data/types';
import { SOURCES, VARIABLES, VARIABLE_IDS } from '../../data/variables';
import { ChartFrame, DataTable, EmptyState, Segmented, Select, SourceInfo } from '../../ui/components';
import { PeriodPicker, resolvePeriod, usePeriodParam } from '../../ui/PeriodPicker';
import { addDays } from '../../../shared/dates';
import { HISTORY_START } from '../../data/live/weather';
import { today } from './useSources';
import { monthlyOf } from './months';
import { RelationTable } from './Relations';
import { upperFirst } from '../../i18n';

const METHODS: ForecastMethod[] = ['auto', 'seasonalAnomaly', 'seasonalTrend', 'holtWinters', 'movingAverage', 'linear'];
const HORIZONS = [3, 6, 12, 24];
const BASES = ['3', '5', '0'] as const;

/** Een keuze in de lijsten: een meetwaarde van een bron of een eigen reeks. */
type Choice = {
  id: string; name: string; unit: string; digits: number; months: Month[]; own: boolean;
  /** De dagwaarden, om de lopende maand mee te laten tellen in de voorspelling. */
  points: RawPoint[]; aggregate: Method;
  /** De komende dagen uit de weersverwachting, als die er zijn. */
  outlook: RawPoint[];
  /** Ondergrens van de voorspelling (de meeste meetwaarden kunnen niet onder nul). */
  floor?: number;
  source: { name: string; url?: string; updated?: string; tier: 1 | 2 | 3 };
};
const OWN = 'eigen-';
const SIGNED: VariableId[] = ['temperature', 'soilTemperature', 'maxTemperature', 'waterBalance'];
/** Waarnemingen hangen vooral van waarnemers af: geen verklaring voor iets anders. */
const NOT_A_DRIVER: string[] = ['observations', 'speciesCount'];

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

export default function AnalysisTab({ series, areaRef }: { series: Partial<Record<VariableId, Series>>; areaRef: string }) {
  const t = useMessages();
  const a = t.analysis;
  const locale = useLocale();
  const stored = uploads.use();
  const choices = useMemo<Choice[]>(() => [
    ...VARIABLE_IDS.filter((id) => VARIABLES[id].frequency !== 'year' && (series[id]?.points.length ?? 0) > 0).map((id) => {
      const s = series[id]!;
      return {
        id, name: t.variables[id].name, unit: VARIABLES[id].unit, digits: VARIABLES[id].digits, months: monthlyOf(s), own: false,
        points: s.points, outlook: s.outlook ?? [], aggregate: VARIABLES[id].aggregate,
        floor: SIGNED.includes(id) ? undefined : 0,
        source: { name: SOURCES[s.source].name, url: SOURCES[s.source].url, updated: s.points.at(-1)?.observed_at, tier: s.confidence_tier },
      };
    }),
    ...stored.filter((u) => u.ref === areaRef && u.points.length).map((u) => ({
      id: OWN + u.id, name: u.name, unit: u.unit, digits: 2, months: monthly(u.points, 'mean', today()), own: true,
      points: u.points, outlook: [], aggregate: 'mean' as const,
      source: { name: t.upload.own, updated: u.points.at(-1)?.observed_at, tier: 2 as const },
    })),
  ], [series, stored, areaRef, t]);
  const ids = choices.map((c) => c.id);
  const byId = new Map(choices.map((c) => [c.id, c]));
  const has = (id: string) => byId.has(id);
  const first = has('temperature') ? 'temperature' : ids[0] ?? 'temperature';
  const [variable, setVariable] = useParam<string>('v', ids, first);
  const d = useDefaults();
  const [method, setMethod] = useParam<ForecastMethod>('methode', METHODS, d.method);
  const [horizon, setHorizon] = useParam<string>('horizon', HORIZONS.map(String), d.horizon);
  const [base, setBase] = useParam<(typeof BASES)[number]>('basis', BASES, d.base);
  const [level, setLevel] = useParam<'80' | '95'>('zekerheid', ['80', '95'], d.level);
  const [x, setX] = useParam<string>('x', ids, has('precipitation') ? 'precipitation' : first);
  const [y, setY] = useParam<string>('y', ids, has('groundwater') ? 'groundwater' : has('soilMoisture') ? 'soilMoisture' : first);
  const [lag, setLag] = useParam<string>('vertraging', ['0', '1', '2', '3', '6'], '0');
  const [season, setSeason] = useParam<'uit' | 'in'>('seizoen', ['uit', 'in'], 'uit');

  const chosen = byId.get(variable);
  const months = useMemo(() => chosen?.months ?? [], [chosen]);

  // Te kort om te voorspellen: eerdere maanden berekenen uit het sterkste verband met de andere meetwaarden.
  const short = !!chosen && months.filter((m) => m.value !== null).length < MIN_MONTHS.auto;
  const others = useMemo(() => (short ? Object.fromEntries(choices
    .filter((c) => !c.own && c.id !== variable && !NOT_A_DRIVER.includes(c.id) && c.months.filter((m) => m.value !== null).length >= MIN_MONTHS.auto)
    .map((c) => [c.id, c.months])) : {}), [short, choices, variable]);
  const relation = useMemo(() => (short ? relate(months, others) : null), [short, months, others]);
  const rebuilt = useMemo(
    () => (relation && relation !== 'tooFew' && relation.strong ? rebuild(months, others, relation) : null),
    [relation, months, others],
  );
  const full = rebuilt?.months ?? months;
  const keep = base === '0' ? full.length : Number(base) * 12;
  const training = full.slice(-keep);
  const measuredMask = rebuilt?.computed.slice(-keep).map((c) => !c);
  // De dagen die van de lopende maand al gemeten zijn, tellen mee voor die maand.
  // En de dagen die de weersverwachting voor de rest van die maand geeft.
  const partial = chosen && training.length ? partialMonths(chosen.points, chosen.aggregate, training, today()) : null;
  const ahead = chosen && training.length ? partialAhead(chosen.points, chosen.outlook, chosen.aggregate, training, today()) : null;
  const trainingKey = `${variable}:${training[0]?.month}:${training.length}:${rebuilt ? 'berekend' : ''}:${partial?.at(-1) ?? ''}:${ahead?.at(-1) ?? ''}`;
  const result = useMemo(
    () => (training.length ? forecast(training, method, Number(horizon), Number(level) as Level, chosen?.floor,
      { partial, ahead, ...(rebuilt && relation && relation !== 'tooFew' ? { measured: measuredMask, extraSd: relation.rmse } : {}) }) : 'tooShort'),
    // `training` is een nieuw stuk van dezelfde reeks; `trainingKey` zegt wanneer het echt verandert.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trainingKey, method, horizon, level],
  );
  const unusual = useMemo(() => anomalies(months), [months]);

  const xMonths = byId.get(x)?.months;
  const yMonths = byId.get(y)?.months;
  // Verbanden over een gekozen periode (standaard alles); het seizoen wordt over de hele reeks bepaald.
  const [span, setSpan] = usePeriodParam('tijd-verband');
  const [view, setView] = usePeriodParam('tijd-voorspelling');
  const last = addDays(today(), -1);
  const viewPeriod = useMemo(() => resolvePeriod(view, HISTORY_START, last, 'all'), [view, last]);
  const spanPeriod = useMemo(() => resolvePeriod(span, HISTORY_START, last, 'all'), [span, last]);
  const matched = useMemo(() => {
    if (!xMonths || !yMonths) return [];
    const [from, to] = [spanPeriod.from.slice(0, 7), spanPeriod.to.slice(0, 7)];
    return pairs(xMonths, yMonths, Number(lag), season === 'uit').filter((p) => p.month >= from && p.month <= to);
  }, [xMonths, yMonths, lag, season, spanPeriod]);
  const r = matched.length >= 12 ? pearson(matched.map((p) => p.x), matched.map((p) => p.y)) : null;
  const rho = matched.length >= 12 ? spearman(matched.map((p) => p.x), matched.map((p) => p.y)) : null;

  if (!choices.length || !chosen) return <EmptyState title={a.forecastTitle}>{a.noSeries}</EmptyState>;

  const options = [
    { label: a.fromSources, options: choices.filter((c) => !c.own).map((c) => ({ value: c.id, label: c.name })) },
    ...(choices.some((c) => c.own) ? [{ label: a.ownData, options: choices.filter((c) => c.own).map((c) => ({ value: c.id, label: c.name })) }] : []),
  ];
  const label = (id: string) => { const c = byId.get(id); return c ? `${c.name}${c.unit ? ` (${c.unit})` : ''}` : id; };
  const number = (v: number, digits = chosen.digits) => formatNumber(v, digits, locale);
  const unit = chosen.unit;

  // Hoeveel van het verleden de grafiek toont; de voorspelling rekent altijd met de gekozen gegevens.
  const shownFrom = `${viewPeriod.from.slice(0, 7)}-01`;
  const shown = (m: Month, i: number) => m.value !== null && monthStart(m.month) >= shownFrom && (!measuredMask || measuredMask[i]);
  const measured = training.flatMap((m, i) => (shown(m, i) ? [{ date: monthStart(m.month), value: m.value! }] : []));
  const z = level === '95' ? 1.96 : 1.2816;
  const spread = relation && relation !== 'tooFew' ? z * relation.rmse : 0;
  const computed = measuredMask ? training.flatMap((m, i) => (m.value !== null && !measuredMask[i] && monthStart(m.month) >= shownFrom
    ? [{ date: monthStart(m.month), value: m.value, low: m.value - spread, high: m.value + spread }] : [])) : [];
  const predicted = typeof result === 'string' ? [] : result.points.map((p) => ({ date: monthStart(p.month), value: p.value, low: p.low, high: p.high, error: p.error }));
  const joint = measured.at(-1);
  const lines = [
    ...(computed.length ? [{ id: 'berekend', label: a.computed, kind: 'computed' as const, slot: 2 as const, points: computed }] : []),
    { id: 'gemeten', label: a.measured, points: measured },
    ...(predicted.length && joint ? [{ id: 'voorspeld', label: a.predicted, kind: 'forecast' as const, points: [{ ...joint, low: joint.value, high: joint.value }, ...predicted] }] : []),
  ];
  const title = `${label(variable)}: ${a.methods[method]}`;
  const round = (v: number) => +v.toFixed(chosen.digits + 2);
  const driverName = (d: { id: string; lag: 0 | 1 }) => `${byId.get(d.id)?.name ?? d.id}${d.lag ? ` ${a.monthBefore}` : ''}`;
  const pct = (v: number) => Math.round(Math.max(0, v) * 100);
  const relationNote = !short || !relation ? null
    : relation === 'tooFew' ? a.relationTooFew(MIN_OVERLAP)
      : relation.strong ? a.relationUsed(months.filter((m) => m.value !== null).length, relation.drivers.map(driverName).join(a.and), pct(relation.r2), `${number(relation.mae, chosen.digits + 1)} ${unit}`.trim())
        : a.relationWeak(pct(relation.r2), pct(MIN_R2));

  return (
    <div className="page">
      <section className="section" aria-labelledby="voorspelling">
        <h2 id="voorspelling">{a.forecastTitle}</h2>
        <p className="muted">{a.forecastText}</p>
        <div className="row controls">
          <Select label={a.variable} value={variable} onChange={setVariable} groups={options} />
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
        {relationNote && <p className="notice" role="status">{relationNote}</p>}
        {!months.length ? <EmptyState title={chosen.name}>{a.noSeries}</EmptyState> : (
          <ChartFrame
            title={title}
            controls={<PeriodPicker value={view} onChange={setView} period={viewPeriod} first={HISTORY_START} last={last} about={title} ranges={['year', '5year', 'all']} fallback="all" />}
            csv={{
              name: `voorspelling-${variable}`,
              rows: [
                [a.month, a.measured, a.computed, a.predicted, a.lower, a.upper, a.expectedError],
                ...[...computed.map((p) => [p.date.slice(0, 7), '', round(p.value), '', round(p.low), round(p.high), '']),
                  ...measured.map((p) => [p.date.slice(0, 7), round(p.value), '', '', '', '', ''])].sort((p, q) => String(p[0]).localeCompare(String(q[0]))),
                ...predicted.map((p) => [p.date.slice(0, 7), '', '', round(p.value), round(p.low), round(p.high), p.error === null ? '' : round(p.error)]),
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
                  { key: 'error', label: a.expectedError, align: 'right', render: (p) => (p.error === null ? '–' : `± ${number(p.error, chosen.digits + 1)}`) },
                ]}
              />
            ) : undefined}
            footer={(
              <>
                <ul className="legend">
                  <li><svg width="26" height="8" aria-hidden="true"><line x1="0" y1="4" x2="26" y2="4" className="legend-line" /></svg>{a.measured}</li>
                  {computed.length > 0 && <li><svg width="26" height="8" aria-hidden="true"><line x1="0" y1="4" x2="26" y2="4" className="legend-line dotted" /></svg>{a.computed} ({level}%)</li>}
                  <li><svg width="26" height="8" aria-hidden="true"><line x1="0" y1="4" x2="26" y2="4" className="legend-line dashed" /></svg>{a.predicted} ({level}%)</li>
                </ul>
                {typeof result !== 'string' && <Accuracy result={result} format={(v) => `${number(v, chosen.digits + 1)} ${unit}`.trim()} />}
                <SourceInfo source={chosen.source.name} url={chosen.source.url} updated={chosen.source.updated} tier={chosen.source.tier} />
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
              digits={chosen.digits}
              anomalies={unusual.map((u) => ({ date: monthStart(u.month), value: u.value })).filter((u) => u.date >= (measured[0]?.date ?? ''))}
              height={320}
            />
          </ChartFrame>
        )}
      </section>

      <section className="section" aria-labelledby="afwijkingen">
        <h2 id="afwijkingen">{a.anomalyTitle}: {chosen.name}</h2>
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
          <Select label={a.first} value={x} onChange={setX} groups={options} />
          <Select label={a.second} value={y} onChange={setY} groups={options} />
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
            <p><strong>{upperFirst(a.strength[strength(r)])}</strong>{strength(r) !== 'none' && `, ${a.direction[r > 0 ? 'up' : 'down']}`}.</p>
            <div className="scatterbox">
              <Scatter points={matched} xLabel={season === 'uit' ? a.deviationOf(label(x)) : label(x)} yLabel={season === 'uit' ? a.deviationOf(label(y)) : label(y)} />
            </div>
          </div>
        )}
      </section>

      <RelationTable series={series} />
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
