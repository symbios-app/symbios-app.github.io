export default function Stats({ stats, unit }) {
  if (!stats) return <p className="muted">Nog geen data om te analyseren.</p>;

  const fmt = (v) => `${v.toFixed(2)} ${unit}`;
  const trend = stats.slopePerHour;
  const trendText =
    Math.abs(trend) < 0.01 ? 'stabiel' : trend > 0 ? 'stijgend' : 'dalend';

  const tiles = [
    ['Metingen', stats.count],
    ['Gemiddelde', fmt(stats.mean)],
    ['Minimum', fmt(stats.min)],
    ['Maximum', fmt(stats.max)],
    ['Standaarddeviatie', fmt(stats.std)],
    ['Trend', `${trendText} (${trend >= 0 ? '+' : ''}${trend.toFixed(3)} ${unit}/uur)`],
    ['Uitschieters (>2σ)', stats.anomalies.length],
  ];

  return (
    <div className="stats">
      {tiles.map(([label, value]) => (
        <div key={label} className="tile">
          <div className="muted">{label}</div>
          <div className="value">{value}</div>
        </div>
      ))}
    </div>
  );
}
