// Getallen, eenheden, datums en de tijdas in beide talen (src/charts/format.ts).
import { describe, expect, it } from 'vitest';
import { resetDefaults, setDefaults } from '../src/data/local';
import { axisTitle, formatAxisValue, formatDate, formatNumber, formatValue, spanText, startsAtZero, timeTicks, unitText } from '../src/charts/format';

const NL = 'nl-NL';
const EN = 'en-GB';
const time = (date: string) => Date.parse(`${date}T00:00:00Z`);

describe('gekozen eenheden', () => {
  it('rekent getal en eenheid samen om, een verschil alleen op schaal', () => {
    setDefaults({ temperature: 'F', wind: 'bft', rain: 'inch' });
    try {
      expect(formatValue(10, '°C', 1, NL)).toBe('50,0 °F');
      expect(formatValue(10, '°C', 1, NL, { sign: true })).toBe('+18,0 °F');
      expect(formatValue(25.4, 'mm', 0, EN)).toBe('1.0 in');
      expect(formatValue(20, 'km/u', 0, NL)).toBe('4 Bft');
      expect(formatValue(15, 'km/u', 0, NL)).toBe('3 Bft');
      // Een verschil in Beaufort bestaat niet: dan m/s.
      expect(formatValue(3.6, 'km/u', 0, NL, { sign: true })).toBe('+1,0 m/s');
      expect(unitText('°C', NL)).toBe('°F');
      expect(formatValue(10, 'µg/m³', 0, NL)).toBe('10 µg/m³');
    } finally {
      resetDefaults();
    }
    expect(formatValue(10, '°C', 1, NL)).toBe('10,0 °C');
  });
});

describe('getallen en eenheden', () => {
  it('Nederlands met komma, Engels met punt, nooit "-0,0"', () => {
    expect(formatNumber(-0.3, 1, NL)).toBe('-0,3');
    expect(formatNumber(-0.3, 1, EN)).toBe('-0.3');
    expect(formatNumber(0.3, 1, NL, true)).toBe('+0,3');
    expect(formatNumber(-0.04, 1, NL)).toBe('0,0');
    expect(formatNumber(-0.04, 1, NL, true)).toBe('0,0');
  });

  it('zet de eenheid erachter: % zonder spatie, de rest met', () => {
    expect(formatValue(-0.3, '%', 1, NL, { sign: true })).toBe('-0,3%');
    expect(formatValue(-0.3, '%', 1, EN, { sign: true })).toBe('-0.3%');
    expect(formatValue(2.4, '°C', 1, NL, { sign: true })).toBe('+2,4 °C');
    expect(formatValue(8, 'mm', 0, NL, { sign: true })).toBe('+8 mm');
    expect(formatValue(12, '', 0, NL)).toBe('12');
  });

  it('noemt eenheden in de taal van de lezer', () => {
    expect(unitText('km/u', EN)).toBe('km/h');
    expect(unitText('km/u', NL)).toBe('km/u');
    expect(unitText('m -mv', NL)).toBe('m -mv');
    expect(unitText('m -mv', NL, true)).toBe('m onder maaiveld');
    expect(formatValue(1.25, 'm -mv', 2, EN)).toBe('1.25 m below ground');
  });

  it('astitels voluit, getallen op de as kort', () => {
    expect(axisTitle('Grondwaterstand', 'm -mv', NL)).toBe('Grondwaterstand (m onder maaiveld)');
    expect(axisTitle('Aantal waarnemingen', '', NL)).toBe('Aantal waarnemingen');
    expect(formatAxisValue(1.5, 'm -mv', 1, NL)).toBe('1,5 m');
    expect(formatAxisValue(40, '%', 0, EN)).toBe('40%');
  });
});

describe('as vanaf 0', () => {
  it('begint bij 0, behalve als 0 geen natuurlijk nulpunt is', () => {
    expect(['mm', '%', 'm -mv', 'µg/m³', 'm³/s', '', 'uur'].every(startsAtZero)).toBe(true);
    expect(['°C', 'pH', 'cm NAP', 'm NAP', 'hPa', 'K'].some(startsAtZero)).toBe(false);
  });
});

describe('datums', () => {
  it('kort een week in tot de dagen met gegevens', () => {
    expect(formatDate('2026-11-30', 'week', NL)).toBe('30 nov – 6 dec 2026');
    expect(formatDate('2026-11-30', 'week', NL, { from: '2026-12-02', to: '2026-12-05' })).toBe('2 – 5 dec 2026');
  });

  it('beschrijft wat een grafiek echt toont', () => {
    expect(spanText('2025-12-01', '2026-11-01', 'month', NL)).toBe('Dec 2025 – nov 2026');
    expect(spanText('2026-01-01', '2026-11-01', 'month', EN)).toBe('Jan – Nov 2026');
    expect(spanText('2026-11-30', '2026-12-06', 'day', NL)).toBe('30 nov – 6 dec 2026');
    expect(spanText('2016-01-01', '2026-01-01', 'year', NL)).toBe('2016 – 2026');
  });
});

describe('de tijdas', () => {
  const labels = (from: string, to: string, max: number, locale = NL) => timeTicks(time(from), time(to), max, locale).map((t) => t.label);

  it('alleen maandnamen, zonder jaar als de grafiek hoogstens 12 maanden beslaat', () => {
    expect(labels('2026-01-01', '2026-06-01', 12)).toEqual(['jan', 'feb', 'mrt', 'apr', 'mei', 'jun']);
    expect(labels('2026-01-01', '2026-06-01', 12, EN)).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']);
  });

  it('meer dan 12 maanden: het jaar alleen bij januari', () => {
    const ticks = labels('2025-06-01', '2026-11-30', 20);
    expect(ticks).toContain('jan 2026');
    expect(ticks.filter((l) => /\d/.test(l))).toEqual(['jan 2026']);
  });

  it('elke maatstreep op het begin van een maand, en niet meer dan er passen', () => {
    const ticks = timeTicks(time('2016-01-01'), time('2026-12-05'), 6, NL);
    expect(ticks.length).toBeLessThanOrEqual(6);
    expect(ticks.every((t) => new Date(t.time).getUTCDate() === 1)).toBe(true);
    expect(ticks.every((t) => /^jan \d{4}$/.test(t.label))).toBe(true);
  });

  it('korter dan twee maanden: dag en maand, nooit een volledige datum', () => {
    const ticks = labels('2026-11-30', '2026-12-06', 7);
    expect(ticks[0]).toBe('30 nov');
    expect(ticks.every((l) => !/\d{4}/.test(l))).toBe(true);
  });
});
