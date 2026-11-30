// De uitgelichte gebieden. Grenzen: src/data/grenzen.json (PDOK, via scripts/gebieden-grenzen.mjs).
// Provincie, type en beheerder zijn met de hand ingevuld en nog niet gecontroleerd; de site meldt dat.
import type { AreaInfo } from './types';

const SBB = 'Staatsbosbeheer';
const NM = 'Natuurmonumenten';
const MORE = 'Meerdere beheerders';

export const CATALOG: AreaInfo[] = [
  { slug: 'kampina', name: 'Kampina & Oisterwijkse Vennen', provinces: ['Noord-Brabant'], type: 'heide', managers: [NM], natura2000: true, featured: true },
  { slug: 'loonse-en-drunense-duinen', name: 'Loonse en Drunense Duinen', provinces: ['Noord-Brabant'], type: 'stuifzand', managers: [NM], natura2000: true, featured: true },
  { slug: 'veluwe', name: 'Veluwe', provinces: ['Gelderland'], type: 'bos', managers: [MORE], natura2000: true, featured: true },
  { slug: 'biesbosch', name: 'Biesbosch', provinces: ['Noord-Brabant', 'Zuid-Holland'], type: 'rivier', managers: [SBB], natura2000: true, featured: true },
  { slug: 'weerribben', name: 'Weerribben', provinces: ['Overijssel'], type: 'laagveen', managers: [SBB], natura2000: true, featured: true },
  { slug: 'dwingelderveld', name: 'Dwingelderveld', provinces: ['Drenthe'], type: 'heide', managers: [NM, SBB], natura2000: true, featured: true },
  { slug: 'drents-friese-wold', name: 'Drents-Friese Wold & Leggelderveld', provinces: ['Drenthe', 'Friesland'], type: 'bos', managers: [SBB, NM], natura2000: true },
  { slug: 'groote-peel', name: 'Groote Peel', provinces: ['Limburg', 'Noord-Brabant'], type: 'hoogveen', managers: [SBB], natura2000: true },
  { slug: 'meinweg', name: 'Meinweg', provinces: ['Limburg'], type: 'heide', managers: [SBB], natura2000: true },
  { slug: 'sallandse-heuvelrug', name: 'Sallandse Heuvelrug', provinces: ['Overijssel'], type: 'heide', managers: [SBB, NM], natura2000: true },
  { slug: 'naardermeer', name: 'Naardermeer', provinces: ['Noord-Holland'], type: 'laagveen', managers: [NM], natura2000: true },
  { slug: 'oostvaardersplassen', name: 'Oostvaardersplassen', provinces: ['Flevoland'], type: 'laagveen', managers: [SBB], natura2000: true },
  { slug: 'utrechtse-heuvelrug', name: 'Nationaal Park Utrechtse Heuvelrug', provinces: ['Utrecht'], type: 'bos', managers: [MORE], natura2000: false },
  { slug: 'van-gogh', name: 'Van Gogh Nationaal Park', provinces: ['Noord-Brabant'], type: 'bos', managers: [MORE], natura2000: false },
];
