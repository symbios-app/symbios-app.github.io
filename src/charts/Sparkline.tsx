/**
 * Klein verloop zonder assen, ter illustratie bij een kerncijfer (dat het getal zelf al noemt).
 * `null` is een gat: daar breekt de lijn, zodat waarden uit verschillende tijden niet verbonden worden.
 */
export default function Sparkline({ values }: { values: (number | null)[] }) {
  const known = values.filter((v): v is number => v !== null);
  if (known.length < 2 || values.length < 2) return null;
  const min = Math.min(...known);
  const span = Math.max(...known) - min || 1;
  const x = (i: number) => ((i / (values.length - 1)) * 100).toFixed(1);
  const y = (v: number) => (26 - ((v - min) / span) * 22).toFixed(1);
  // Aaneengesloten stukken zonder gat.
  const runs: { i: number; v: number }[][] = [];
  values.forEach((v, i) => {
    if (v === null) return;
    if (i > 0 && values[i - 1] !== null && runs.length) runs.at(-1)!.push({ i, v });
    else runs.push([{ i, v }]);
  });
  return (
    <svg className="sparkline" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      {runs.map((run) => (run.length > 1 ? (
        <g key={run[0].i}>
          <path className="sparkline-fill" d={`M${x(run[0].i)},30L${run.map((p) => `${x(p.i)},${y(p.v)}`).join('L')}L${x(run.at(-1)!.i)},30Z`} />
          <polyline points={run.map((p) => `${x(p.i)},${y(p.v)}`).join(' ')} vectorEffect="non-scaling-stroke" />
        </g>
      ) : <circle key={run[0].i} className="sparkline-dot" cx={x(run[0].i)} cy={y(run[0].v)} r="1.6" />))}
    </svg>
  );
}
