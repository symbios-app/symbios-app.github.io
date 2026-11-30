// Spreidingsdiagram van twee meetwaarden, met de best passende rechte lijn.
import { scaleLinear } from 'd3-scale';
import { regression } from '../../shared/forecast';
import { useLocale } from '../app/preferences';
import { formatDate } from './format';

const W = 560;
const H = 360;
const M = { top: 10, right: 12, bottom: 44, left: 56 };

export default function Scatter({ points, xLabel, yLabel }: {
  points: { month: string; x: number; y: number }[]; xLabel: string; yLabel: string;
}) {
  const locale = useLocale();
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = scaleLinear().domain([Math.min(...xs), Math.max(...xs)]).nice(5).range([M.left, W - M.right]);
  const y = scaleLinear().domain([Math.min(...ys), Math.max(...ys)]).nice(5).range([H - M.bottom, M.top]);
  const fit = regression(xs, ys);
  const [from, to] = x.domain();
  const number = (v: number) => v.toLocaleString(locale, { maximumFractionDigits: 2 });
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${xLabel} / ${yLabel}`}>
        {y.ticks(5).map((tick) => (
          <g key={tick}>
            <line className="chart-grid" x1={M.left} x2={W - M.right} y1={y(tick)} y2={y(tick)} />
            <text className="chart-tick" x={M.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">{number(tick)}</text>
          </g>
        ))}
        {x.ticks(6).map((tick) => <text key={tick} className="chart-tick" x={x(tick)} y={H - M.bottom + 18} textAnchor="middle">{number(tick)}</text>)}
        <text className="chart-tick" x={(M.left + W - M.right) / 2} y={H - 6} textAnchor="middle">{xLabel}</text>
        <text className="chart-tick" transform={`translate(12,${(H - M.bottom) / 2}) rotate(-90)`} textAnchor="middle">{yLabel}</text>
        <clipPath id="scatter-clip"><rect x={M.left} y={M.top} width={W - M.left - M.right} height={H - M.top - M.bottom} /></clipPath>
        <line className="chart-fit" clipPath="url(#scatter-clip)" x1={x(from)} y1={y(fit.intercept + fit.slope * from)} x2={x(to)} y2={y(fit.intercept + fit.slope * to)} />
        {points.map((p) => (
          <circle key={p.month} className="chart-point" cx={x(p.x)} cy={y(p.y)} r={3.5}>
            <title>{`${formatDate(`${p.month}-01`, 'month', locale)}: ${number(p.x)} / ${number(p.y)}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}
