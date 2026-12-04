// Canadese Fire Weather Index (Van Wagner 1987), zoals EFFIS die ook gebruikt. Een lopend systeem: de
// vochtcodes van gisteren bepalen die van vandaag. Uit dagwaarden van het weermodel: de hoogste temperatuur,
// de laagste luchtvochtigheid en de hoogste wind staan voor de middag, de neerslag is de dagsom. Daardoor
// ligt de uitkomst iets hoger dan de officiële index op 12 uur; het verloop en de klassen zijn bruikbaar.

export type FireWeather = { date: string; temperature: number; humidity: number; wind: number; rain: number };
export type FireCodes = { ffmc: number; dmc: number; dc: number };
export type FireDay = FireCodes & { date: string; isi: number; bui: number; fwi: number };

/** Startwaarden volgens de standaard (na de winter). */
export const START: FireCodes = { ffmc: 85, dmc: 6, dc: 15 };
/**
 * Effectieve daglengte (DMC) en daglengtefactor (DC) per maand, afhankelijk van de breedtegraad (zoals in het
 * R-pakket cffdrs van de Canadese bosdienst). De standaardtabel geldt boven 30° noorderbreedte; rond de evenaar
 * zijn de dagen het hele jaar even lang en op het zuidelijk halfrond is de tabel gespiegeld.
 */
const DAY_LENGTHS = {
  north: [6.5, 7.5, 9, 12.8, 13.9, 13.9, 12.4, 10.9, 9.4, 8, 7, 6],
  subtropicNorth: [7.9, 8.4, 8.9, 9.5, 9.9, 10.2, 10.1, 9.7, 9.1, 8.6, 8.1, 7.8],
  subtropicSouth: [10.1, 9.6, 9.1, 8.5, 8.1, 7.8, 7.9, 8.3, 8.9, 9.4, 9.9, 10.2],
  south: [11.5, 10.5, 9.2, 7.9, 6.8, 6.2, 6.5, 7.4, 8.7, 10, 11.2, 11.8],
};
const DAY_FACTORS = {
  north: [-1.6, -1.6, -1.6, 0.9, 3.8, 5.8, 6.4, 5, 2.4, 0.4, -1.6, -1.6],
  south: [6.4, 5, 2.4, 0.4, -1.6, -1.6, -1.6, -1.6, -1.6, 0.9, 3.8, 5.8],
};
/** Standaard: de breedte waarvoor de index is opgesteld (Canada, ±46° noord). */
export const STANDARD_LATITUDE = 46;

export function dayLength(month: number, latitude = STANDARD_LATITUDE) {
  if (latitude > 30) return DAY_LENGTHS.north[month - 1];
  if (latitude > 10) return DAY_LENGTHS.subtropicNorth[month - 1];
  if (latitude > -10) return 9;
  if (latitude > -30) return DAY_LENGTHS.subtropicSouth[month - 1];
  return DAY_LENGTHS.south[month - 1];
}

export function dayFactor(month: number, latitude = STANDARD_LATITUDE) {
  if (latitude > 20) return DAY_FACTORS.north[month - 1];
  if (latitude <= -20) return DAY_FACTORS.south[month - 1];
  return 1.4;
}

/** Fijne brandstof (strooisel): reageert binnen een dag. */
export function ffmc(previous: number, t: number, h: number, w: number, rain: number) {
  let mo = (147.2 * (101 - previous)) / (59.5 + previous);
  if (rain > 0.5) {
    const rf = rain - 0.5;
    const wet = 42.5 * rf * Math.exp(-100 / (251 - mo)) * (1 - Math.exp(-6.93 / rf));
    mo = mo > 150 ? mo + wet + 0.0015 * (mo - 150) ** 2 * Math.sqrt(rf) : mo + wet;
    mo = Math.min(mo, 250);
  }
  const ed = 0.942 * h ** 0.679 + 11 * Math.exp((h - 100) / 10) + 0.18 * (21.1 - t) * (1 - Math.exp(-0.115 * h));
  let m = mo;
  if (mo > ed) {
    const ko = 0.424 * (1 - (h / 100) ** 1.7) + 0.0694 * Math.sqrt(w) * (1 - (h / 100) ** 8);
    m = ed + (mo - ed) * 10 ** -(ko * 0.581 * Math.exp(0.0365 * t));
  } else {
    const ew = 0.618 * h ** 0.753 + 10 * Math.exp((h - 100) / 10) + 0.18 * (21.1 - t) * (1 - Math.exp(-0.115 * h));
    if (mo < ew) {
      const k1 = 0.424 * (1 - ((100 - h) / 100) ** 1.7) + 0.0694 * Math.sqrt(w) * (1 - ((100 - h) / 100) ** 8);
      m = ew - (ew - mo) * 10 ** -(k1 * 0.581 * Math.exp(0.0365 * t));
    }
  }
  return Math.max(0, Math.min(101, (59.5 * (250 - m)) / (147.2 + m)));
}

/** Humuslaag (enkele centimeters): reageert in weken. */
export function dmc(previous: number, t: number, h: number, rain: number, month: number, latitude = STANDARD_LATITUDE) {
  let po = previous;
  if (rain > 1.5) {
    const re = 0.92 * rain - 1.27;
    const mo = 20 + Math.exp(5.6348 - po / 43.43);
    const b = po <= 33 ? 100 / (0.5 + 0.3 * po) : po <= 65 ? 14 - 1.3 * Math.log(po) : 6.2 * Math.log(po) - 17.2;
    const mr = mo + (1000 * re) / (48.77 + b * re);
    po = Math.max(0, 244.72 - 43.43 * Math.log(mr - 20));
  }
  const drying = t > -1.1 ? 1.894 * (t + 1.1) * (100 - h) * dayLength(month, latitude) * 1e-4 : 0;
  return Math.max(0, po + drying);
}

/** Diepe, compacte laag: reageert in maanden (droogte). */
export function dc(previous: number, t: number, rain: number, month: number, latitude = STANDARD_LATITUDE) {
  let d = previous;
  if (rain > 2.8) {
    const rd = 0.83 * rain - 1.27;
    const qr = 800 * Math.exp(-d / 400) + 3.937 * rd;
    d = Math.max(0, 400 * Math.log(800 / qr));
  }
  const pe = Math.max(0, (0.36 * (Math.max(t, -2.8) + 2.8) + dayFactor(month, latitude)) / 2);
  return d + pe;
}

/** Hoe snel een vuur zich verspreidt. */
export function isi(f: number, w: number) {
  const m = (147.2 * (101 - f)) / (59.5 + f);
  return 0.208 * Math.exp(0.05039 * w) * 91.9 * Math.exp(-0.1386 * m) * (1 + m ** 5.31 / 4.93e7);
}

/** Hoeveel brandstof er beschikbaar is. */
export function bui(p: number, d: number) {
  if (p === 0 && d === 0) return 0;
  const u = p <= 0.4 * d ? (0.8 * p * d) / (p + 0.4 * d) : p - (1 - (0.8 * d) / (p + 0.4 * d)) * (0.92 + (0.0114 * p) ** 1.7);
  return Math.max(0, u);
}

export function fwi(r: number, u: number) {
  const fd = u <= 80 ? 0.626 * u ** 0.809 + 2 : 1000 / (25 + 108.64 * Math.exp(-0.023 * u));
  const b = 0.1 * r * fd;
  return b > 1 ? Math.exp(2.72 * (0.434 * Math.log(b)) ** 0.647) : b;
}

/** De index dag na dag. Een dag zonder volledige gegevens slaat de reeks over; de codes lopen dan door. */
export function fireIndex(days: FireWeather[], start: FireCodes = START, latitude = STANDARD_LATITUDE): FireDay[] {
  let codes = start;
  return days.flatMap((day) => {
    const { temperature: t, wind: w, rain } = day;
    const h = Math.max(0, Math.min(100, day.humidity));
    if (![t, h, w, rain].every(Number.isFinite)) return [];
    const month = Number(day.date.slice(5, 7));
    codes = { ffmc: ffmc(codes.ffmc, t, h, w, rain), dmc: dmc(codes.dmc, t, h, rain, month, latitude), dc: dc(codes.dc, t, rain, month, latitude) };
    const spread = isi(codes.ffmc, w);
    const fuel = bui(codes.dmc, codes.dc);
    return [{ date: day.date, ...codes, isi: spread, bui: fuel, fwi: fwi(spread, fuel) }];
  });
}

/** Klassen van EFFIS: zeer laag, laag, matig, hoog, zeer hoog, extreem. */
export const FWI_CLASSES = [5.2, 11.2, 21.3, 38, 50];
