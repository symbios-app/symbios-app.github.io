// Spreidingsdiagram van twee meetwaarden, met de best passende rechte lijn. De assen dragen grootheid en eenheid voluit,
// de getallen hun korte eenheid.
import { scaleLinear } from 'd3-scale';
import { regression } from '../../shared/forecast';
import { useLocale } from '../app/preferences';
import { converterFor, formatAxisValue, formatDate, formatValue, tickDigits } from './format';
import { useDefaults } from '../data/local';

const W = 560;
const H = 360;

export default function Scatter({ points: given, xLabel, yLabel, xUnit: givenX, yUnit: givenY, digits = 2, difference = false }: {
  points: { month: string; x: number; y: number }[];
  /** Astitels met eenheid, bv. "Neerslag (mm)". */
  xLabel: string; yLabel: string;
  xUnit: string; yUnit: string;
  /** Decimalen in de tooltip van een punt. */
  digits?: number;
  /** Afwijkingen in plaats van waarden: bij omrekenen (°F …) alleen de schaal. */
  difference?: boolean;
}) {
  const locale = useLocale();
  // Instellingen → Eenheden: eerst omrekenen, zodat de assen ronde getallen krijgen.
  const { temperature, wind, rain } = useDefaults();
  const cx = converterFor(givenX, digits, { temperature, wind, rain }, difference);
  const cy = converterFor(givenY, digits, { temperature, wind, rain }, difference);
  const points = cx.same && cy.same ? given : given.map((p) => ({ ...p, x: cx.convert(p.x), y: cy.convert(p.y) }));
  const xUnit = cx.unit;
  const yUnit = cy.unit;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const yScale = scaleLinear().domain([Math.min(...ys), Math.max(...ys)]).nice(5);
  const yTicks = yScale.ticks(5);
  const yLabels = yTicks.map((tick) => formatAxisValue(tick, yUnit, tickDigits(yTicks), locale));
  // De marge links groeit mee met de langste waarde, plus ruimte voor de astitel.
  const xScale = scaleLinear().domain([Math.min(...xs), Math.max(...xs)]).nice(5);
  const xTicks = xScale.ticks(6);
  const xLabels = xTicks.map((tick) => formatAxisValue(tick, xUnit, tickDigits(xTicks), locale));
  // Links ruimte voor de langste waarde en de astitel; rechts voor de helft van het laatste getal op de x-as.
  const M = {
    top: 10, bottom: 46,
    left: 32 + Math.ceil(Math.max(2, ...yLabels.map((l) => l.length)) * 6.3),
    right: Math.max(14, Math.ceil((xLabels.at(-1)?.length ?? 0) * 3.3) + 4),
  };
  const x = xScale.range([M.left, W - M.right]);
  const y = yScale.range([H - M.bottom, M.top]);
  const fit = regression(xs, ys);
  const [from, to] = x.domain();
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${xLabel} / ${yLabel}`}>
        {yTicks.map((tick, i) => (
          <g key={tick}>
            <line className="chart-grid" x1={M.left} x2={W - M.right} y1={y(tick)} y2={y(tick)} />
            <text className="chart-tick" x={M.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">{yLabels[i]}</text>
          </g>
        ))}
        {xTicks.map((tick, i) => (
          <text key={tick} className="chart-tick" x={x(tick)} y={H - M.bottom + 18} textAnchor="middle">{xLabels[i]}</text>
        ))}
        <text className="chart-axis-title" x={(M.left + W - M.right) / 2} y={H - 8} textAnchor="middle">{xLabel}</text>
        <text className="chart-axis-title" transform={`translate(12,${(H - M.bottom + M.top) / 2}) rotate(-90)`} dy="0.32em" textAnchor="middle">{yLabel}</text>
        <clipPath id="scatter-clip"><rect x={M.left} y={M.top} width={W - M.left - M.right} height={H - M.top - M.bottom} /></clipPath>
        {points.map((p) => (
          <circle key={p.month} className="chart-point" cx={x(p.x)} cy={y(p.y)} r={4}>
            <title>{`${formatDate(`${p.month}-01`, 'month', locale)}: ${formatValue(p.x, xUnit, cx.digits, locale)}, ${formatValue(p.y, yUnit, cy.digits, locale)}`}</title>
          </circle>
        ))}
        <line className="chart-fit" clipPath="url(#scatter-clip)" x1={x(from)} y1={y(fit.intercept + fit.slope * from)} x2={x(to)} y2={y(fit.intercept + fit.slope * to)} />
      </svg>
    </div>
  );
}
