// CSV met eigen metingen inlezen en streng controleren: datum en waarde per regel.

export const MAX_ROWS = 20_000;

/** Splitst CSV-tekst in cellen; kent aanhalingstekens en kiest ; of , of tab als scheiding. */
export function splitCsv(text: string) {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text; // BOM van Excel
  const head = clean.slice(0, clean.indexOf('\n') + 1 || clean.length);
  const delimiter = [';', '\t', ','].find((d) => head.includes(d)) ?? ';';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (clean[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delimiter) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return rows;
}

/** JJJJ-MM-DD of DD-MM-JJJJ (ook met /), eventueel met een tijd erachter; null als het geen echte dag is. */
export function parseDate(text: string) {
  const t = text.trim().split(/[ T]/)[0];
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  const dutch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(t);
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : dutch ? [dutch[3], dutch[2], dutch[1]] : ['', '', ''];
  if (!y) return null;
  const date = new Date(Date.UTC(+y, +m - 1, +d));
  if (date.getUTCFullYear() !== +y || date.getUTCMonth() !== +m - 1 || date.getUTCDate() !== +d) return null;
  return date.toISOString().slice(0, 10);
}

/** Getal met decimale punt of komma; geen duizendtallen. */
export function parseNumber(text: string) {
  const t = text.trim().replace(',', '.');
  return /^-?\d+(\.\d+)?([eE]-?\d+)?$/.test(t) ? Number(t) : null;
}

export type CsvError = { line: number; reason: 'date' | 'value' | 'future' | 'columns' };
export type CsvResult = { points: { observed_at: string; value: number }[]; errors: CsvError[]; skipped: number; tooMany: boolean };

export function readMeasurements(text: string, today: string): CsvResult {
  const rows = splitCsv(text);
  const errors: CsvError[] = [];
  const byDate = new Map<string, number[]>();
  // Een kopregel is de eerste regel waarvan de eerste cel geen datum is.
  const start = rows.length && parseDate(rows[0][0] ?? '') === null ? 1 : 0;
  let skipped = 0;
  for (let i = start; i < Math.min(rows.length, start + MAX_ROWS); i++) {
    const row = rows[i];
    if (row.every((c) => c.trim() === '')) continue;
    const line = i + 1;
    const date = parseDate(row[0] ?? '');
    const value = parseNumber(row[1] ?? '');
    const reason = row.length < 2 ? 'columns' : date === null ? 'date' : date > today ? 'future' : value === null ? 'value' : null;
    if (reason) {
      skipped++;
      if (errors.length < 20) errors.push({ line, reason });
      continue;
    }
    byDate.set(date!, [...(byDate.get(date!) ?? []), value!]);
  }
  // Meerdere metingen op één dag worden gemiddeld.
  const points = [...byDate].sort(([a], [b]) => a.localeCompare(b))
    .map(([observed_at, v]) => ({ observed_at, value: v.reduce((a, b) => a + b, 0) / v.length }));
  return { points, errors, skipped, tooMany: rows.length - start > MAX_ROWS };
}
