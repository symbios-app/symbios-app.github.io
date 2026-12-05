// Zet de Ellenberg-waarden van Tichý e.a. (2023) om naar public/data/ellenberg.json: per soort vocht, zuurgraad en
// voedselrijkdom. Bron: https://zenodo.org/records/7427088 (CC BY 4.0), blad "Tab-IVs-Tichy-et-al2023".
// Gebruik: node scripts/ellenberg.mjs <pad naar Indicator.values-tables-2022-11-07-Zenodo.v2.xlsx>
// Zonder extra pakketten: een xlsx is een zip met XML; alleen de twee nodige onderdelen worden uitgepakt.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

const SHEET = 'xl/worksheets/sheet10.xml';
const file = process.argv[2];
if (!file) throw new Error('Geef het pad naar het xlsx-bestand mee.');
const zip = readFileSync(file);

/** Eén bestand uit de zip, via de centrale map aan het eind. */
function entry(name) {
  let end = zip.length - 22;
  while (zip.readUInt32LE(end) !== 0x06054b50) end--;
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const extra = zip.readUInt16LE(at + 30);
    const comment = zip.readUInt16LE(at + 32);
    const local = zip.readUInt32LE(at + 42);
    if (zip.toString('utf8', at + 46, at + 46 + nameLength) === name) {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + size);
      return (method === 8 ? inflateRawSync(data) : data).toString('utf8');
    }
    at += 46 + nameLength + extra + comment;
  }
  throw new Error(`${name} ontbreekt`);
}

const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const strings = [...entry('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)]
  .map(([, si]) => decode([...si.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));

const cells = (row) => Object.fromEntries([...row.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(([, col, attrs, inner]) => {
  const v = /<v>([\s\S]*?)<\/v>/.exec(inner ?? '')?.[1];
  return [col, v === undefined ? '' : /t="s"/.test(attrs) ? strings[Number(v)] : decode(v)];
}));

// Kolommen: B soort, E vocht, F zuurgraad, G voedselrijkdom (de eerste twee rijen zijn koppen).
const number = (v) => (v === '' || v === 'NA' || v === 'x' ? null : Math.round(Number(v) * 10) / 10);
const out = {};
let rows = 0;
for (const [, row] of entry(SHEET).matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)) {
  const c = cells(row);
  if (!/^\d+$/.test(c.A ?? '')) continue;
  rows++;
  const values = [number(c.E), number(c.F), number(c.G)];
  if (values.every((v) => v === null)) continue;
  out[c.B.trim().toLowerCase()] = values;
}
mkdirSync('public/data', { recursive: true });
writeFileSync('public/data/ellenberg.json', JSON.stringify({
  source: 'Tichý et al. (2023), Ellenberg-type indicator values for European vascular plant species, J. Veg. Sci. 34: e13168. https://doi.org/10.5281/zenodo.7427088 (CC BY 4.0)',
  columns: ['moisture', 'reaction', 'nutrients'],
  species: out,
}));
console.log(`${rows} soorten gelezen, ${Object.keys(out).length} met minstens één waarde`);
