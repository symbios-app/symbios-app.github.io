// Analyse draait in de browser: gratis, onbeperkt en zonder API-key.
// Voor zwaardere analyses: zie de SQL-view api_daily_stats in supabase/schema.sql.

export function analyze(rows) {
  const points = rows
    .filter((r) => r.value !== null && r.value !== undefined)
    .map((r) => ({ t: new Date(r.observed_at).getTime(), v: Number(r.value) }));

  const n = points.length;
  if (n === 0) return null;

  const values = points.map((p) => p.v);
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const variance = values.reduce((a, v) => a + (v - mean) ** 2, 0) / n;
  const std = Math.sqrt(variance);

  // Lineaire regressie: trend in eenheden per uur.
  let slopePerHour = 0;
  if (n > 1) {
    const t0 = points[0].t;
    const xs = points.map((p) => (p.t - t0) / 3_600_000);
    const xMean = xs.reduce((a, b) => a + b, 0) / n;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (xs[i] - xMean) * (values[i] - mean);
      den += (xs[i] - xMean) ** 2;
    }
    slopePerHour = den ? num / den : 0;
  }

  // Uitschieters: meer dan 2 standaarddeviaties van het gemiddelde.
  const anomalies = std
    ? points.filter((p) => Math.abs(p.v - mean) > 2 * std)
    : [];

  return {
    count: n,
    min: Math.min(...values),
    max: Math.max(...values),
    mean,
    std,
    latest: values[n - 1],
    slopePerHour,
    anomalies,
    movingAverage: movingAverage(points, 5),
    points,
  };
}

function movingAverage(points, window) {
  return points.map((p, i) => {
    const slice = points.slice(Math.max(0, i - window + 1), i + 1);
    return { t: p.t, v: slice.reduce((a, s) => a + s.v, 0) / slice.length };
  });
}
