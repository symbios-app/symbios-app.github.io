// Eigen SVG-tijdreeksgrafiek: lijn of staven, referentiegebied, voorspelling met band, gemarkeerde
// afwijkingen en maatregelen. Aanwijzen of de pijltjestoetsen tonen de waarden op een datum.
import { scaleLinear, scaleUtc } from 'd3-scale';
import { area, curveMonotoneX, line } from 'd3-shape';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { stepDays, type Step } from '../../shared/aggregate';
import { daysBetween, toTime } from '../../shared/dates';
import { useLocale, useMessages } from '../app/preferences';
import { useDefaults } from '../data/local';
import { converterFor, formatAxisValue, formatDate, formatValue, startsAtZero, tickDigits, timeTicks } from './format';

export type ChartPoint = { date: string; value: number; low?: number; high?: number };
export type ChartSeries = {
  id: string;
  label: string;
  points: ChartPoint[];
  /** 1–3: vaste kleur én lijnstijl, zodat een reeks niet alleen aan kleur te herkennen is. */
  slot?: 1 | 2 | 3;
  /** computed: berekend uit een verband (met band), forecast: voorspeld (met band). */
  kind?: 'measured' | 'forecast' | 'smooth' | 'computed';
};
export type Mark = { date: string; label: string };

type Props = {
  title: string;
  /** Astitel links: grootheid en eenheid voluit, bv. "Temperatuur (°C)" (zie `axisTitle`). Verplicht, zodat hij nooit ontbreekt. */
  yLabel: string;
  series: ChartSeries[];
  step: Step;
  unit: string;
  digits: number;
  /** De dagen waarvan er gegevens zijn; een week aan de rand wordt daartoe ingekort ("3 – 6 dec", niet "30 nov – 6 dec"). */
  within?: { from?: string; to?: string };
  type?: 'line' | 'bar';
  reference?: { min?: number; max?: number } | null;
  marks?: Mark[];
  anomalies?: ChartPoint[];
  height?: number;
  /** De as vanaf 0 laten beginnen; standaard volgens de eenheid (startsAtZero: niet bij temperatuur, pH, NAP). */
  zero?: boolean;
};

const MARGIN = { top: 14, right: 14, bottom: 26 };
/** Ruimte voor de astitel links van de getallen. */
const TITLE_SPACE = 22;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** De gewone afstand tussen twee punten in dagen (de mediaan), om een echt gat van een gewone tussenpoos te onderscheiden. */
function typicalSpacing(points: ChartPoint[]) {
  if (points.length < 3) return 0;
  const gaps = points.slice(1).map((p, i) => daysBetween(points[i].date, p.date)).sort((a, b) => a - b);
  return gaps[gaps.length >> 1];
}

export default function TimeChart({
  title, yLabel, series: given, step, unit: givenUnit, digits: givenDigits, within, type = 'line', reference: givenReference, marks = [],
  anomalies: givenAnomalies, height = 260, zero,
}: Props) {
  const t = useMessages();
  const locale = useLocale();
  const { axis, temperature, wind, rain } = useDefaults();
  const [ref, width] = useWidth();
  // Instellingen → Eenheden: eerst alles omrekenen (°F, m/s …), zodat de as ronde getallen krijgt.
  const { series, unit, digits, reference, anomalies } = useMemo(() => {
    const c = converterFor(givenUnit, givenDigits, { temperature, wind, rain });
    const point = (p: ChartPoint): ChartPoint => ({
      ...p, value: c.convert(p.value), ...(p.low === undefined ? {} : { low: c.convert(p.low) }), ...(p.high === undefined ? {} : { high: c.convert(p.high) }),
    });
    return {
      series: c.same ? given : given.map((s) => ({ ...s, points: s.points.map(point) })),
      unit: c.unit,
      digits: c.digits,
      reference: c.same || !givenReference ? givenReference : {
        ...(givenReference.min === undefined ? {} : { min: c.convert(givenReference.min) }),
        ...(givenReference.max === undefined ? {} : { max: c.convert(givenReference.max) }),
      },
      anomalies: c.same ? givenAnomalies ?? [] : (givenAnomalies ?? []).map(point),
    };
  }, [given, givenUnit, givenDigits, givenReference, givenAnomalies, temperature, wind, rain]);
  const [active, setActive] = useState<number | null>(null);
  const clip = useId();

  const dates = useMemo(() => [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort(), [series]);
  const lookup = useMemo(() => series.map((s) => new Map(s.points.map((p) => [p.date, p]))), [series]);

  if (!dates.length) return <p className="muted chart-empty">{t.chart.empty}</p>;

  const innerHeight = height - MARGIN.top - MARGIN.bottom;
  const values = series.flatMap((s) => s.points.flatMap((p) => [p.value, p.low ?? p.value, p.high ?? p.value]));
  let min = Math.min(...values);
  let max = Math.max(...values);
  // De as begint bij 0 (staven altijd), zodat kleine verschillen niet groot lijken; onder 0 loopt hij door.
  // Instellingen → Grafieken: "Volg de waarden" zet de as rond de waarden, behalve bij staven.
  const fromZero = type === 'bar' || (zero ?? (axis === 'zero' && startsAtZero(unit)));
  if (fromZero) { min = Math.min(0, min); max = Math.max(0, max); }
  // Eén waarde (bv. één peilbuismeting in een week): een kleine marge rond die waarde, niet ±1 in elke eenheid.
  if (min === max) { const spread = min === 0 ? 1 : Math.abs(min) * 0.25; min = fromZero && min >= 0 ? 0 : min - spread; max += spread; }
  const pad = (max - min) * 0.08;

  const first = toTime(dates[0]);
  const last = toTime(dates.at(-1)!);
  const half = (stepDays(step) * 86_400_000) / 2;
  const y = scaleLinear().domain([fromZero && min === 0 ? 0 : min - pad, fromZero && max === 0 ? 0 : max + pad]).nice(5).range([innerHeight, 0]);
  const yTicks = y.ticks(5);
  const yDigits = tickDigits(yTicks);
  const yLabels = yTicks.map((tick) => formatAxisValue(tick, unit, yDigits, locale));
  // De getallen links bepalen hoe breed de marge moet zijn (ongeveer 6,3 px per teken bij 11 px).
  const left = TITLE_SPACE + 10 + Math.ceil(Math.max(2, ...yLabels.map((l) => l.length)) * 6.3);
  const innerWidth = width - left - MARGIN.right;
  const x = scaleUtc()
    .domain(first === last || type === 'bar' ? [first - half, last + half] : [first, last])
    .range([0, innerWidth]);
  const at = (date: string) => x(toTime(date));

  // Een gat in de reeks onderbreekt de lijn, in plaats van er een rechte streep overheen te trekken. Een gat is langer dan
  // 2,5 keer de gewone afstand tussen twee metingen: bij een peilbuis die om de twee weken gemeten wordt dus ruim een
  // maand, bij dagwaarden ruim twee dagen.
  const segments = (points: ChartPoint[]) => {
    const gap = Math.max(stepDays(step), typicalSpacing(points)) * 2.5;
    return points.reduce<ChartPoint[][]>((out, p) => {
      const previous = out.at(-1)?.at(-1);
      if (previous && daysBetween(previous.date, p.date) <= gap) out.at(-1)!.push(p);
      else out.push([p]);
      return out;
    }, []);
  };

  // Een vloeiende lijn die nooit voorbij de punten uitschiet (monotoon tussen elk paar punten).
  const path = line<ChartPoint>().x((p) => at(p.date)).y((p) => y(p.value)).curve(curveMonotoneX);
  const band = area<ChartPoint>().x((p) => at(p.date)).y0((p) => y(p.low ?? p.value)).y1((p) => y(p.high ?? p.value)).curve(curveMonotoneX);
  // Eén gemeten reeks krijgt een zacht verloop eronder (zoals in Apple Gezondheid); bij meer reeksen niet.
  const fill = area<ChartPoint>().x((p) => at(p.date)).y0(innerHeight).y1((p) => y(p.value)).curve(curveMonotoneX);
  // Zijn er weinig punten (zoals metingen van een peilbuis), dan blijven ze als stip zichtbaar op de lijn.
  const dotted = (points: ChartPoint[]) => points.length <= innerWidth / 10;
  const fillId = `${clip}-vlak`;
  const barWidth = Math.max(1, Math.min(28, (innerWidth / Math.max(1, (last - first) / (half * 2) + 1)) - 2));

  const [domainFrom, domainTo] = x.domain().map((d) => d.getTime());
  const room = Math.max(2, Math.floor(innerWidth / 72));
  // Jaarstaven dragen het jaar; al het andere maanden (of dagen bij minder dan twee maanden).
  const xTicks = step === 'year'
    ? dates.filter((_, i) => i % Math.ceil(dates.length / room) === 0).map((d) => ({ time: toTime(d), label: d.slice(0, 4) }))
    : timeTicks(domainFrom, domainTo, room, locale);
  const value = (v: number) => formatValue(v, unit, digits, locale);
  const when = (d: string) => formatDate(d, step, locale, within);

  const move = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const time = x.invert(((e.clientX - box.left) / box.width) * innerWidth).getTime();
    let best = 0;
    for (let i = 1; i < dates.length; i++) if (Math.abs(toTime(dates[i]) - time) < Math.abs(toTime(dates[best]) - time)) best = i;
    setActive(best);
  };
  const key = (e: KeyboardEvent) => {
    const current = active ?? dates.length - 1;
    const jump = Math.max(1, Math.round(dates.length / 20));
    const next = { ArrowLeft: current - 1, ArrowRight: current + 1, PageUp: current - jump, PageDown: current + jump, Home: 0, End: dates.length - 1 }[e.key];
    if (e.key === 'Escape') setActive(null);
    if (next === undefined) return;
    e.preventDefault();
    setActive(Math.min(dates.length - 1, Math.max(0, next)));
  };

  const date = active === null ? null : dates[Math.min(active, dates.length - 1)];
  const rows = date === null ? [] : series.flatMap((s, i) => {
    const point = lookup[i].get(date);
    return point ? [{ s, point }] : [];
  });
  const mark = date === null ? undefined : marks.find((m) => Math.abs(daysBetween(m.date, date)) <= stepDays(step) / 2);
  const readout = date === null ? '' : [
    when(date),
    ...rows.map(({ s, point }) => `${s.label}: ${value(point.value)}`),
  ].join('. ');

  return (
    <div className="chart" ref={ref}>
      <svg
        width={width}
        height={height}
        role="application"
        aria-label={`${title}. ${t.chart.keys}`}
        tabIndex={0}
        onKeyDown={key}
        onFocus={() => setActive((a) => a ?? dates.length - 1)}
        onBlur={() => setActive(null)}
      >
        <clipPath id={clip}><rect width={innerWidth} height={innerHeight} /></clipPath>
        <g transform={`translate(${left},${MARGIN.top})`}>
          {reference && (reference.min !== undefined || reference.max !== undefined) && (
            <rect
              className="chart-reference"
              clipPath={`url(#${clip})`}
              width={innerWidth}
              y={y(reference.max ?? y.domain()[1])}
              height={Math.max(0, y(reference.min ?? y.domain()[0]) - y(reference.max ?? y.domain()[1]))}
            />
          )}
          {yTicks.map((tick, i) => (
            <g key={tick} transform={`translate(0,${y(tick)})`}>
              <line className="chart-grid" x2={innerWidth} />
              <text className="chart-tick" x={-8} dy="0.32em" textAnchor="end">{yLabels[i]}</text>
            </g>
          ))}
          <text className="chart-axis-title" transform={`translate(${12 - left},${innerHeight / 2}) rotate(-90)`} dy="0.32em" textAnchor="middle">{yLabel}</text>
          {xTicks.map((tick) => (
            <text key={tick.time} className="chart-tick" x={x(tick.time)} y={innerHeight + 18} textAnchor="middle">{tick.label}</text>
          ))}

          <g clipPath={`url(#${clip})`}>
            {marks.filter((m) => toTime(m.date) >= x.domain()[0].getTime() && toTime(m.date) <= x.domain()[1].getTime()).map((m) => (
              <g key={`${m.date}-${m.label}`} className="chart-mark" transform={`translate(${at(m.date)},0)`}>
                <line y2={innerHeight} />
                <path d="M-5 0h10l-5 8z" />
                <title>{`${formatDate(m.date, 'day', locale)}: ${m.label}`}</title>
              </g>
            ))}

            {series.map((s) => {
              const cls = `chart-series chart-slot-${s.slot ?? 0} chart-${s.kind ?? 'measured'}`;
              if (type === 'bar' && s.kind !== 'forecast' && s.kind !== 'computed') {
                return (
                  <g key={s.id} className={cls}>
                    {s.points.map((p) => (
                      <rect
                        key={p.date}
                        className="chart-bar"
                        x={at(p.date) - barWidth / 2}
                        width={barWidth}
                        y={Math.min(y(p.value), y(0))}
                        height={Math.abs(y(p.value) - y(0))}
                        rx={Math.min(3, barWidth / 3)}
                      />
                    ))}
                  </g>
                );
              }
              const filled = series.length === 1 && (s.kind ?? 'measured') === 'measured';
              return (
                <g key={s.id} className={cls}>
                  {filled && (
                    <>
                      <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                        <stop className="chart-fill-stop" offset="0" stopOpacity="0.24" />
                        <stop className="chart-fill-stop" offset="1" stopOpacity="0" />
                      </linearGradient>
                      {segments(s.points).filter((part) => part.length > 1).map((part) => (
                        <path key={`vlak-${part[0].date}`} className="chart-area" fill={`url(#${fillId})`} d={fill(part) ?? ''} />
                      ))}
                    </>
                  )}
                  {s.points.some((p) => p.low !== undefined) && <path className="chart-band" d={band(s.points) ?? ''} />}
                  {segments(s.points).map((part) => (part.length > 1
                    ? <path key={part[0].date} className="chart-line" d={path(part) ?? ''} />
                    : <circle key={part[0].date} className="chart-dot" cx={at(part[0].date)} cy={y(part[0].value)} r={3.5} />))}
                  {dotted(s.points) && (s.kind ?? 'measured') === 'measured' && s.points.map((p) => (
                    <circle key={`stip-${p.date}`} className="chart-dot chart-dot-on" cx={at(p.date)} cy={y(p.value)} r={3.5} />
                  ))}
                </g>
              );
            })}

            {anomalies.map((p) => (
              <path key={p.date} className="chart-anomaly" d="M0 -6L6 0L0 6L-6 0Z" transform={`translate(${at(p.date)},${y(p.value)})`}>
                <title>{`${t.chart.anomaly}: ${when(p.date)}, ${value(p.value)}`}</title>
              </path>
            ))}
          </g>

          {date !== null && (
            <g className="chart-cursor">
              <line x1={at(date)} x2={at(date)} y2={innerHeight} />
              {rows.map(({ s, point }) => (
                <circle key={s.id} className={`chart-slot-${s.slot ?? 0}`} cx={at(date)} cy={y(point.value)} r={4.5} />
              ))}
            </g>
          )}
          <rect
            className="chart-hit"
            width={innerWidth}
            height={innerHeight}
            onPointerMove={move}
            onPointerDown={move}
            onPointerLeave={() => setActive(null)}
          />
        </g>
      </svg>

      {date !== null && (
        <div className="chart-tooltip" style={{ left: `${Math.min(Math.max(left + at(date), 90), width - 90)}px` }}>
          <strong>{when(date)}</strong>
          {rows.map(({ s, point }) => (
            <div key={s.id}>
              <i className={`chart-key chart-slot-${s.slot ?? 0}`} />
              <span>{s.label}</span>
              <b className="num">{value(point.value)}</b>
              {(s.kind === 'forecast' || s.kind === 'computed') && point.low !== undefined && (
                <small className="num">{value(point.low)} – {value(point.high!)}</small>
              )}
            </div>
          ))}
          {mark && <div className="chart-tooltip-mark">{mark.label}</div>}
        </div>
      )}
      <span className="visually-hidden" role="status">{readout}</span>
    </div>
  );
}
