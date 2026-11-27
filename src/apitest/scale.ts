// Instelbare kleurschaal bovenop palette.ts.
import { PALETTES, makeScale, type Palette, type RGBA, type Scale } from './palette';

export type Settings = {
  palette?: keyof typeof PALETTES; // leeg = past bij het gegeven
  mode: 'fixed' | 'spread'; // vaste kleur per waarde, of kleuren uitgesmeerd van lo tot hi
  lo?: number;
  hi?: number;
  minSpan?: number;
  opacity?: number;
};
export const DEFAULTS: Settings = { mode: 'fixed' };

// Schalen die bij doorzichtig beginnen: bij uitsmeren het hele zichtbare verloop gebruiken.
const SEQUENTIAL = new Map<Palette, { zero: number; from: number; to: number }>([
  [PALETTES.rain, { zero: 0.05, from: 0.2, to: 8 }],
  [PALETTES.probability, { zero: 0, from: 10, to: 100 }],
  [PALETTES.cloud, { zero: 0, from: 10, to: 100 }],
]);

const clean = (v: number) => +v.toFixed(6);
function niceStep(raw: number) {
  const unit = 10 ** Math.floor(Math.log10(raw));
  return unit * ([1, 2, 5, 10].find((m) => m * unit >= raw) ?? 10);
}

/** Duidelijk maar niet overdreven: het gemeten bereik, niet smaller dan een minimum, op ronde getallen. */
export function autoRange(palette: Palette, min: number, max: number, minSpan?: number) {
  const span = Math.max(max - min, minSpan ?? palette.minSpan * 0.3) || 1;
  let lo = (min + max) / 2 - span / 2;
  let hi = lo + span;
  if (palette.floor != null && lo < palette.floor && min >= palette.floor) {
    hi += palette.floor - lo;
    lo = palette.floor;
  }
  const step = niceStep((hi - lo) / 4);
  return { lo: clean(Math.floor(clean(lo / step)) * step), hi: clean(Math.ceil(clean(hi / step)) * step) };
}

export function buildScale(s: Settings, fallback: Palette, min: number, max: number): Scale {
  const palette = (s.palette && PALETTES[s.palette]) || fallback;
  if (s.mode === 'fixed') {
    const sc = makeScale({ ...palette, minSpan: s.minSpan ?? palette.minSpan }, min, max);
    // Zelf gekozen van/tot verandert alleen het bereik van de legenda, niet de kleur per waarde.
    return { ...sc, lo: s.lo ?? sc.lo, hi: s.hi ?? sc.hi, color: palette.absolute ? sc.color : makeScale({ ...palette, minSpan: 0 }, s.lo ?? sc.lo, s.hi ?? sc.hi).color };
  }
  const auto = autoRange(palette, min, max, s.minSpan);
  const lo = s.lo ?? auto.lo;
  const hi = s.hi ?? auto.hi;
  if (!palette.absolute) return { ...makeScale({ ...palette, minSpan: 0 }, lo, hi), min, max };

  // Blijf binnen de kleurfamilie rond deze waarden (koud blijft blauw), maar met meer verschil.
  const sequential = SEQUENTIAL.get(palette);
  const width = palette.minSpan * 1.6; // duidelijker verschil, zonder van kleurfamilie te wisselen
  let from = sequential?.from ?? (lo + hi) / 2 - width / 2;
  let to = sequential?.to ?? from + width;
  if (!sequential && palette.floor != null && from < palette.floor) {
    to += palette.floor - from;
    from = palette.floor;
  }
  const base = makeScale(palette, from, to);
  const color = (v: number): RGBA => {
    if (sequential && v <= sequential.zero) return base.color(sequential.zero);
    const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)));
    return base.color(from + t * (to - from));
  };
  return { lo, hi, min, max, color };
}
