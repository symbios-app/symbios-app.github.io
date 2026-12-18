import { describe, expect, it } from 'vitest';
import { columnName, crc32, excelDate, sheetName, xlsx, zip } from '../src/charts/xlsx';
import { workbook, exportable, type WorkbookTexts } from '../src/features/tools/workbook';
import { TOOLS, toolById, toolPath } from '../src/features/tools/tools';
import type { Series } from '../src/data/types';

/** De bestanden uit een zip zonder compressie, via de centrale map. */
function unzip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files = new Map<string, string>();
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const offset = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const start = offset + 30 + view.getUint16(offset + 26, true);
    const data = bytes.subarray(start, start + size);
    expect(crc32(data)).toBe(crc);
    files.set(name, new TextDecoder().decode(data));
    at += 46 + nameLength;
  }
  return files;
}

describe('xlsx', () => {
  it('rekent de CRC-32 zoals zip die verwacht', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('maakt een zip met de juiste bestanden en controlegetallen', () => {
    const files = unzip(zip([{ name: 'a.txt', data: new TextEncoder().encode('hallo') }, { name: 'map/b.xml', data: new TextEncoder().encode('<x/>') }]));
    expect([...files.keys()]).toEqual(['a.txt', 'map/b.xml']);
    expect(files.get('a.txt')).toBe('hallo');
  });

  it('kolomnamen, datums en bladnamen', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
    expect(excelDate('1900-03-01')).toBe(61);
    expect(excelDate('2026-12-18')).toBe(46374);
    expect(sheetName('Gegevens [ruw]: a/b?')).toBe('Gegevens  ruw   a b');
    expect(sheetName('x'.repeat(40))).toHaveLength(31);
  });

  it('zet tekst als tekst (nooit als formule), getallen als getal en datums met datumopmaak', () => {
    const files = unzip(xlsx([
      { name: 'Gegevens', header: true, rows: [['Datum', 'Neerslag (mm)'], [{ date: '2026-01-01' }, 3.5], ['=SOM(A1)', null], ['a & <b>', -1]] },
      { name: 'Gegevens', rows: [['dubbel']] },
    ]));
    expect([...files.keys()]).toContain('xl/worksheets/sheet2.xml');
    const sheet = files.get('xl/worksheets/sheet1.xml')!;
    expect(sheet).toContain('<c r="A1" t="inlineStr" s="2"><is><t xml:space="preserve">Datum</t></is></c>');
    expect(sheet).toContain('<c r="A2" s="1"><v>46023</v></c><c r="B2"><v>3.5</v></c>');
    expect(sheet).toContain('<t xml:space="preserve">=SOM(A1)</t>');
    expect(sheet).not.toContain('<f>');
    expect(sheet).toContain('a &amp; &lt;b&gt;');
    expect(sheet).toContain('state="frozen"');
    // Twee bladen met dezelfde naam weigert Excel: de tweede krijgt een nummer.
    expect(files.get('xl/workbook.xml')).toContain('<sheet name="Gegevens 2" sheetId="2" r:id="rId2"/>');
    expect(files.get('[Content_Types].xml')).toContain('/xl/worksheets/sheet2.xml');
  });
});

const TEXTS: WorkbookTexts = {
  data: 'Gegevens', about: 'Toelichting', place: 'Plek', date: 'Datum', variable: 'Meetwaarde', unit: 'Eenheid', source: 'Bron',
  link: 'Link', step: 'Stap', from: 'Eerste', to: 'Laatste', values: 'Waarden', steps: { day: 'dag', week: 'week', month: 'maand', year: 'jaar' },
  name: 'Naam', ref: 'Verwijzing', period: 'Periode', made: 'Gemaakt op', note: 'Uit open bronnen.',
};
const series = (variable: Series['variable'], unit: string, points: [string, number][]): Series => ({
  variable, unit, source: 'openmeteo', resolution_m: 9000, confidence_tier: 3, points: points.map(([observed_at, value]) => ({ observed_at, value })),
});

describe('werkboek', () => {
  const data = {
    precipitation: series('precipitation', 'mm', [['2026-01-01', 1], ['2026-01-02', 2], ['2026-02-01', 4]]),
    temperature: series('temperature', '°C', [['2026-01-01', 2], ['2026-01-02', 4], ['2026-02-01', 6]]),
    observations: { ...series('observations', '', [['2026-01-01', 7], ['2026-02-01', 9]]), source: 'gbif' as const },
  };
  const period = { from: '2026-01-01', to: '2026-02-28' };
  const make = (step: 'day' | 'month') => workbook(data, {
    step, period, texts: TEXTS, names: (id) => id, unitText: (u) => u, place: { name: 'Kampina', ref: 'n2000~Kampina' }, today: '2026-12-18',
  });

  it('telt per maand op of middelt, zoals de meetwaarde dat vraagt', () => {
    const [sheet] = make('month');
    // Kolommen in de vaste volgorde van de meetwaarden.
    expect(sheet.rows[0]).toEqual(['Datum', 'observations', 'temperature (°C)', 'precipitation (mm)']);
    expect(sheet.rows[1]).toEqual([{ date: '2026-01-01' }, 7, 3, 3]);
    expect(sheet.rows[2]).toEqual([{ date: '2026-02-01' }, 9, 6, 4]);
  });

  it('maakt een maandreeks niet fijner dan hij is, en zegt dat in de toelichting', () => {
    const [sheet, about, info] = make('day');
    expect(sheet.rows).toHaveLength(4);
    expect(sheet.rows[2]).toEqual([{ date: '2026-01-02' }, null, 4, 2]);
    expect(about.rows[1]).toEqual(['observations', '', 'GBIF (incl. Waarneming.nl)', 'https://www.gbif.org/', 'maand', { date: '2026-01-01' }, { date: '2026-02-01' }, 2]);
    expect(info.rows[0]).toEqual(['Naam', 'Kampina']);
  });

  it('laat reeksen zonder waarden in de periode weg', () => {
    expect(exportable(data, { from: '2025-01-01', to: '2025-12-31' })).toEqual([]);
  });
});

describe('tools', () => {
  it('brengt elke tool na het kiezen van een plek naar de juiste plek', () => {
    expect(toolById('voorspellen')!.target!('n2000~Veluwe')).toBe('/gebieden/n2000~Veluwe?tab=analyse#voorspelling');
    expect(toolById('kaartlagen')!.target!('punt~52.1,5.1,1000', 'Boxtel')).toBe('/gebieden/punt~52.1%2C5.1%2C1000?naam=Boxtel#gebiedskaart');
    expect(toolById('rapport')!.target!('n2000~Veluwe')).toBe('/gebieden/n2000~Veluwe/rapport');
    expect(toolPath(toolById('vergelijken')!)).toBe('/vergelijken');
    expect(toolPath(toolById('excel')!)).toBe('/tools/excel');
    expect(TOOLS.every((t) => t.direct || t.target || t.id === 'excel')).toBe(true);
  });
});
