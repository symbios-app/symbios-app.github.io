// Eenvoudige SVG-lijngrafiek, zonder extra libraries.

const W = 640;
const H = 220;
const PAD = 32;

export default function Chart({ stats, unit }) {
  if (!stats || stats.count < 2) {
    return (
      <p className="muted">
        Minimaal twee metingen nodig voor een grafiek. Er komt ongeveer elke 15 minuten een nieuwe
        meting bij.
      </p>
    );
  }

  const { points, movingAverage, min, max } = stats;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const span = max - min || 1;

  const x = (t) => PAD + ((t - t0) / (t1 - t0 || 1)) * (W - PAD * 2);
  const y = (v) => H - PAD - ((v - min) / span) * (H - PAD * 2);
  const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t)},${y(p.v)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="History-grafiek">
      <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} className="axis" />
      <text x={4} y={y(max) + 4} className="label">{max.toFixed(1)}{unit}</text>
      <text x={4} y={y(min) + 4} className="label">{min.toFixed(1)}{unit}</text>
      <text x={PAD} y={H - 8} className="label">{new Date(t0).toLocaleString('nl-NL')}</text>
      <text x={W - PAD} y={H - 8} className="label" textAnchor="end">
        {new Date(t1).toLocaleString('nl-NL')}
      </text>
      <path d={path(points)} className="line" />
      <path d={path(movingAverage)} className="line ma" />
      {points.map((p) => (
        <circle key={p.t} cx={x(p.t)} cy={y(p.v)} r={2.5} className="point">
          <title>{`${new Date(p.t).toLocaleString('nl-NL')}: ${p.v}${unit}`}</title>
        </circle>
      ))}
    </svg>
  );
}
