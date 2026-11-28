// Instelbare kleurschaal bovenop palette.ts.
import { PALETTES, makeScale, type Palette, type RGBA, type Scale } from './palette';

export type Settings = {
  palette?: keyof typeof PALETTES; // leeg = past bij het gegeven
  mode: 'fixed' | 'spread'; // vaste kleur per waarde, of kleuren uitgesmeerd van lo tot hi
  lo?: number;
  hi?: number;
  minSpan?: number;
  opacity?: number;
  smooth?: number; // overgang tussen meetpunten: 0 = rechthoeken, 1 = geleidelijk, tot 4
};
const SEE_THROUGH = new Map<Palette, number>([[PALETTES.rain, 0.05], [PALETTES.probability, 0], [PALETTES.cloud, 0]]);

// Standaard contrast: de kleuren worden verdeeld over wat er gemeten is.
export const DEFAULTS: Settings = { mode: 'spread' };

/** Kleurverloop voor contrast, passend bij waar de waarden zitten (koud blijft blauw, heet blijft rood). */
function ramp(palette: Palette, lo: number, hi: number): string[] {
  const mid = (lo + hi) / 2;
  if (palette === PALETTES.temperature) {
    if (mid <= 8) return ['#08306b', '#2171b5', '#6baed6', '#c6dbef', '#f7fbff'];
    if (mid < 18) return ['#2c7fb8', '#7fcdbb', '#edf8b1', '#fec44f', '#ec7014'];
    return ['#fff7bc', '#fec44f', '#fe9929', '#e31a1c', '#67000d'];
  }
  if (palette === PALETTES.rain || palette === PALETTES.probability) return ['#ffffff', '#c6dbef', '#6baed6', '#2171b5', '#08306b'];
  if (palette === PALETTES.cloud) return ['#ffffff', '#bdbdbd', '#525252'];
  if (palette === PALETTES.humidity || palette === PALETTES.soilMoisture) {
    const wet = mid >= (palette === PALETTES.humidity ? 60 : 0.2);
    return wet ? ['#f6e8c3', '#80cdc1', '#2171b5', '#08306b'] : ['#543005', '#bf812d', '#f6e8c3'];
  }
  // Luchtkwaliteit en UV: tinten van de klasse waarin de waarden vallen, zodat schone lucht niet rood wordt.
  const AIR = [PALETTES.pm10, PALETTES.pm25, PALETTES.no2, PALETTES.ozone, PALETTES.so2, PALETTES.aqi, PALETTES.uv];
  if (AIR.includes(palette)) {
    const base = makeScale(palette, mid, mid).color(mid).slice(0, 3);
    const mix = (to: number, part: number) => '#' + base.map((c) => Math.round(c + (to - c) * part).toString(16).padStart(2, '0')).join('');
    return [mix(255, 0.85), mix(0, 0), mix(0, 0.65)];
  }
  // Overige schalen: het hele eigen verloop.
  return palette.stops.map(([, colour]) => colour);
}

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

  // Een breed temperatuurbereik heeft met de vaste kleuren al volop contrast.
  if (palette === PALETTES.temperature && hi - lo >= 20) return { ...makeScale(palette, min, max), lo, hi, min, max };

  const colours = ramp(palette, lo, hi);
  const stretched = makeScale({
    absolute: false, minSpan: 0, stops: colours.map((c, i): [number, string] => [i / (colours.length - 1), c]),
  }, lo, hi);
  // Geen regen (of 0 % kans/bewolking) blijft doorzichtig.
  const zero = SEE_THROUGH.get(palette);
  const color = (v: number): RGBA => (zero != null && v <= zero ? [255, 255, 255, 0] : stretched.color(v));
  return { lo, hi, min, max, color };
}
