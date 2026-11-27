// Kleurschalen die passen bij wat je bekijkt.
// absolute: een kleur hoort bij een vaste waarde (1,4 °C is overal hetzelfde blauw).
// relative: de kleuren verdelen zich over het meetbereik, maar nooit smaller dan minSpan.

type Stop = [number, string]; // waarde (absolute) of positie 0–1 (relative), #rrggbb of #rrggbbaa
export type Palette = { absolute: boolean; stops: Stop[]; minSpan: number; floor?: number };

const absolute = (minSpan: number, stops: Stop[], floor?: number): Palette => ({ absolute: true, stops, minSpan, floor });
const relative = (minSpan: number, colors: string[], floor?: number): Palette =>
  ({ absolute: false, minSpan, floor, stops: colors.map((c, i) => [i / (colors.length - 1), c]) });

const air = (limits: number[]) => absolute(limits[2],
  limits.map((v, i) => [v, ['#50f0e6', '#50ccaa', '#f0e641', '#ff5050', '#960032', '#7d2181'][i]]), 0);

export const PALETTES = {
  temperature: absolute(10, [[-20, '#08306b'], [-10, '#2166ac'], [0, '#4393c3'], [5, '#92c5de'], [10, '#d1e5f0'],
    [15, '#fee090'], [20, '#fdae61'], [25, '#f46d43'], [30, '#d73027'], [40, '#7f0000']]),
  rain: absolute(5, [[0, '#ffffff00'], [0.05, '#ffffff00'], [0.2, '#ffffffdd'], [1, '#c6dbef'], [3, '#6baed6'],
    [8, '#2171b5'], [25, '#08306b']], 0),
  probability: absolute(100, [[0, '#ffffff00'], [20, '#ffffffcc'], [50, '#9ecae1'], [100, '#08519c']], 0),
  cloud: absolute(100, [[0, '#ffffff00'], [40, '#ffffffbb'], [100, '#636363']], 0),
  humidity: absolute(30, [[0, '#8c510a'], [30, '#d8b365'], [60, '#f6e8c3'], [80, '#80cdc1'], [100, '#08519c']], 0),
  soilMoisture: absolute(0.15, [[0, '#8c510a'], [0.1, '#d8b365'], [0.2, '#f6e8c3'], [0.3, '#80cdc1'], [0.45, '#2171b5'],
    [0.6, '#08306b']], 0),
  wind: absolute(20, [[0, '#ffffff00'], [5, '#c7e9e4'], [20, '#41b6c4'], [40, '#225ea8'], [70, '#6a1b9a'], [120, '#3f007d']], 0),
  radiation: absolute(200, [[0, '#252a4a'], [50, '#6a5c8f'], [200, '#f2a93b'], [500, '#ffe45c'], [1000, '#fffbe0']], 0),
  uv: absolute(3, [[0, '#4eb400'], [3, '#f7e400'], [6, '#f85900'], [8, '#d8001d'], [11, '#6b49c8']], 0),
  pm10: air([0, 20, 40, 50, 100, 150]),
  pm25: air([0, 10, 20, 25, 50, 75]),
  no2: air([0, 40, 90, 120, 230, 340]),
  ozone: air([0, 50, 100, 130, 240, 380]),
  so2: air([0, 100, 200, 350, 500, 750]),
  aqi: air([0, 20, 40, 60, 80, 100]),
  pollution: relative(10, ['#ffffff', '#f0e641', '#ff5050', '#7d2181'], 0),
  pressure: absolute(10, [[960, '#54278f'], [990, '#9e9ac8'], [1013, '#f7f7f7'], [1030, '#fdb863'], [1050, '#b35806']]),
  elevation: relative(10, ['#1a7837', '#a6d96a', '#fee08b', '#bf812d', '#8c510a', '#f5f5f5']),
  water: relative(1, ['#ffffff', '#c6dbef', '#6baed6', '#2171b5', '#08306b'], 0),
  neutral: relative(1, ['#f7fcfd', '#bfd3e6', '#8c96c6', '#88419d', '#4d004b']),
  // Bodem (SoilGrids)
  ph: absolute(2, [[3.5, '#d73027'], [4.5, '#fc8d59'], [5.5, '#fee08b'], [6.5, '#91cf60'], [7.5, '#4575b4'], [8.5, '#313695']]),
  organic: relative(1, ['#f6e8c3', '#dfc27d', '#bf812d', '#8c510a', '#3d2203'], 0),
  clay: relative(10, ['#fff5eb', '#fdbe85', '#e6550d', '#7f2704'], 0),
  sand: relative(10, ['#fffff0', '#fee391', '#fec44f', '#cc7a00'], 0),
  soilWater: relative(5, ['#d8b365', '#f6e8c3', '#80cdc1', '#2171b5', '#08306b'], 0),
  density: relative(0.2, ['#f0f0f0', '#969696', '#252525'], 0),
  // Grondwater: meters onder maaiveld, ondiep = nat
  depth: absolute(1, [[0, '#08306b'], [0.5, '#2171b5'], [1, '#6baed6'], [1.5, '#c6dbef'], [2.5, '#f6e8c3'], [4, '#bf812d'],
    [10, '#543005']]),
  area: relative(100, ['#e5f5e0', '#74c476', '#00441b'], 0),
};

/** Welke schaal hoort bij een Open-Meteo-variabele. */
export function paletteFor(variable: string): Palette {
  const P = PALETTES;
  const rules: [RegExp, Palette][] = [
    [/precipitation_probability/, P.probability],
    [/temperature|dew_point/, P.temperature],
    [/precipitation|rain|snowfall|showers/, P.rain],
    [/cloud_cover/, P.cloud],
    [/soil_moisture/, P.soilMoisture],
    [/humidity/, P.humidity],
    [/wind_(speed|gusts)/, P.wind],
    [/uv_index/, P.uv],
    // Dagsommen van straling zijn in MJ/m², dus niet op de W/m²-schaal.
    [/radiation_sum|sunshine|daylight/, P.neutral],
    [/radiation|irradiance/, P.radiation],
    [/^pm10/, P.pm10], [/^pm2_5/, P.pm25], [/nitrogen_dioxide/, P.no2], [/ozone/, P.ozone], [/sulphur/, P.so2],
    [/european_aqi/, P.aqi],
    [/ammonia|carbon_monoxide|dust|aerosol|pollen/, P.pollution],
    [/^pressure/, P.pressure],
    [/elevation/, P.elevation],
    [/river_discharge|wave|evapotranspiration/, P.water],
  ];
  return rules.find(([re]) => re.test(variable))?.[1] ?? P.neutral;
}

export type RGBA = [number, number, number, number];
const parse = (hex: string): RGBA => [1, 3, 5, 7].map((i) => (i < hex.length ? parseInt(hex.slice(i, i + 2), 16) : 255)) as RGBA;
export const css = ([r, g, b, a]: RGBA) => `rgba(${r},${g},${b},${+(a / 255).toFixed(3)})`;
export const hex = (c: RGBA) => '#' + c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');

export type Scale = { lo: number; hi: number; min: number; max: number; color: (v: number) => RGBA };

/** Schaal voor gemeten waarden tussen min en max. lo–hi is het bereik van de legenda. */
export function makeScale(palette: Palette, min: number, max: number): Scale {
  const extra = Math.max(0, palette.minSpan - (max - min)) / 2;
  let lo = min - extra;
  let hi = max + extra;
  if (palette.floor != null && lo < palette.floor && min >= palette.floor) {
    hi += palette.floor - lo;
    lo = palette.floor;
  }
  const stops = palette.stops.map(([x, c]) => [x, parse(c)] as const);
  const color = (v: number): RGBA => {
    const x = palette.absolute ? v : (v - lo) / (hi - lo || 1);
    const i = stops.findIndex(([s]) => s >= x);
    if (i === 0) return stops[0][1];
    if (i < 0) return stops[stops.length - 1][1];
    const [a, from] = stops[i - 1];
    const [b, to] = stops[i];
    const t = (x - a) / (b - a);
    return from.map((c, k) => Math.round(c + (to[k] - c) * t)) as RGBA;
  };
  return { lo, hi, min, max, color };
}
