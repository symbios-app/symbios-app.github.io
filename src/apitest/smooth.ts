// Hoe lang de kleurovergang tussen twee meetpunten is.
//   0    → geen overgang: elk punt een eigen rechthoek
//   1    → geleidelijk van punt naar punt
//   > 1  → de meetwaarden eerst over hun buren uitgesmeerd, dus nog langere overgangen

export type Grid = { grid: (number | null)[]; rows: number; cols: number };

/** Gaussisch gemiddelde met buurpunten; lege punten tellen niet mee en blijven leeg. */
export function blur({ grid, rows, cols }: Grid, sigma: number): (number | null)[] {
  if (!(sigma > 0)) return grid;
  const reach = Math.ceil(sigma * 2.5);
  return grid.map((value, i) => {
    if (value == null) return null;
    const row = Math.floor(i / cols), col = i % cols;
    let sum = 0, weight = 0;
    for (let r = Math.max(0, row - reach); r <= Math.min(rows - 1, row + reach); r++) {
      for (let c = Math.max(0, col - reach); c <= Math.min(cols - 1, col + reach); c++) {
        const v = grid[r * cols + c];
        if (v == null) continue;
        const w = Math.exp(-((r - row) ** 2 + (c - col) ** 2) / (2 * sigma * sigma));
        sum += v * w;
        weight += w;
      }
    }
    return sum / weight;
  });
}

/** Aandeel van het volgende punt, `f` van 0 (op dit punt) tot 1 (op het volgende). */
export function blend(f: number, length: number) {
  if (length >= 1) return f;
  if (length <= 0) return f < 0.5 ? 0 : 1;
  return Math.max(0, Math.min(1, (f - 0.5) / length + 0.5));
}

/** Waarde op rasterpositie (x, y) in puntnummers; null waar het dichtstbijzijnde punt leeg is. */
export function sampleAt({ grid, rows, cols }: Grid, x: number, y: number, length: number): number | null {
  x = Math.max(0, Math.min(cols - 1, x));
  y = Math.max(0, Math.min(rows - 1, y));
  if (grid[Math.round(y) * cols + Math.round(x)] == null) return null;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = blend(x - x0, length), fy = blend(y - y0, length);
  let sum = 0, weight = 0;
  for (const [row, wy] of [[y0, 1 - fy], [Math.min(rows - 1, y0 + 1), fy]]) {
    for (const [col, wx] of [[x0, 1 - fx], [Math.min(cols - 1, x0 + 1), fx]]) {
      const v = grid[row * cols + col];
      if (v != null && wx * wy > 0) { sum += v * wx * wy; weight += wx * wy; }
    }
  }
  return weight ? sum / weight : grid[Math.round(y) * cols + Math.round(x)];
}
