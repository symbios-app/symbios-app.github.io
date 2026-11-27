// Pure rekenfuncties voor de combinatiekaart.
export type Op = '+' | '-' | '*' | '/';
export const OPS: Record<Op, string> = { '/': '÷ gedeeld door', '-': '− verschil', '+': '+ opgeteld', '*': '× keer' };
export const SYMBOL: Record<Op, string> = { '/': '÷', '-': '−', '+': '+', '*': '×' };
/** Delen door (bijna) nul geeft zinloos grote getallen: daar tonen we niets. */
export const NEAR_ZERO = 0.1;

export function apply(op: Op, a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
  if (op === '+') return a + b;
  if (op === '-') return a - b;
  if (op === '*') return a * b;
  return Math.abs(b) < NEAR_ZERO ? NaN : a / b;
}

export type Lattice = {
  grid: (number | null)[]; rows: number; cols: number; // rij 0 = zuid
  bounds: [[number, number], [number, number]];
};

/** Waarde op een willekeurig punt, lineair tussen de omliggende meetpunten. NaN als daar niets is. */
export function sampleLattice(l: Lattice, lat: number, lon: number): number {
  const [[south, west], [north, east]] = l.bounds;
  const clamp = (v: number, n: number) => Math.max(0, Math.min(n - 1, v));
  const y = clamp(((lat - south) / (north - south)) * l.rows - 0.5, l.rows);
  const x = clamp(((lon - west) / (east - west)) * l.cols - 0.5, l.cols);
  if (l.grid[Math.round(y) * l.cols + Math.round(x)] == null) return NaN;
  let sum = 0;
  let weight = 0;
  for (const row of [Math.floor(y), Math.ceil(y)]) {
    for (const col of [Math.floor(x), Math.ceil(x)]) {
      const v = l.grid[row * l.cols + col];
      const w = (1 - Math.abs(y - row) || 1e-6) * (1 - Math.abs(x - col) || 1e-6);
      if (v != null) { sum += v * w; weight += w; }
    }
  }
  return sum / weight;
}

/** Bereik zonder de uiterste 2 %, zodat een paar uitschieters de schaal niet oprekken. */
export function typicalRange(values: ArrayLike<number>) {
  const sorted = Array.from(values).filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  return { min: sorted[Math.floor((sorted.length - 1) * 0.02)], max: sorted[Math.ceil((sorted.length - 1) * 0.98)] };
}
