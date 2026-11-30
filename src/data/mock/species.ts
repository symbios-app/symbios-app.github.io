// Soorten met hun piekmaand. De namen zijn echt; de waarnemingen zijn verzonnen.
import { addDays, monthOf } from '../../../shared/dates';
import type { AreaType, LatLon, Species, SpeciesRecord, TaxonGroup } from '../types';
import { seeded } from './random';

type Entry = Species & { habitats: AreaType[]; peak: number; /** Hoe sterk de soort aan het seizoen hangt, 0–1. */ seasonal: number; common: number };

const s = (id: string, nl: string, en: string, latin: string, group: TaxonGroup, habitats: AreaType[], peak: number, seasonal: number, common: number): Entry =>
  ({ id, nl, en, latin, group, habitats, peak, seasonal, common });

const HEATH: AreaType[] = ['heide', 'stuifzand'];
const WET: AreaType[] = ['laagveen', 'rivier'];

export const SPECIES: Entry[] = [
  s('nachtzwaluw', 'Nachtzwaluw', 'European nightjar', 'Caprimulgus europaeus', 'birds', [...HEATH, 'bos'], 6, 0.97, 4),
  s('boomleeuwerik', 'Boomleeuwerik', 'Woodlark', 'Lullula arborea', 'birds', [...HEATH, 'bos'], 4, 0.8, 7),
  s('zwarte-specht', 'Zwarte specht', 'Black woodpecker', 'Dryocopus martius', 'birds', ['bos', 'heide'], 3, 0.35, 6),
  s('wespendief', 'Wespendief', 'Honey buzzard', 'Pernis apivorus', 'birds', ['bos'], 7, 0.95, 2),
  s('roerdomp', 'Roerdomp', 'Eurasian bittern', 'Botaurus stellaris', 'birds', ['laagveen'], 4, 0.6, 3),
  s('bruine-kiekendief', 'Bruine kiekendief', 'Western marsh harrier', 'Circus aeruginosus', 'birds', WET, 5, 0.8, 5),
  s('zeearend', 'Zeearend', 'White-tailed eagle', 'Haliaeetus albicilla', 'birds', WET, 3, 0.25, 2),
  s('blauwborst', 'Blauwborst', 'Bluethroat', 'Luscinia svecica', 'birds', [...WET, 'hoogveen'], 5, 0.9, 7),
  s('kraanvogel', 'Kraanvogel', 'Common crane', 'Grus grus', 'birds', ['hoogveen'], 4, 0.7, 3),
  s('ree', 'Ree', 'Roe deer', 'Capreolus capreolus', 'mammals', ['bos', 'heide', 'stuifzand', 'rivier'], 5, 0.2, 9),
  s('eekhoorn', 'Eekhoorn', 'Red squirrel', 'Sciurus vulgaris', 'mammals', ['bos'], 10, 0.35, 7),
  s('bever', 'Bever', 'Eurasian beaver', 'Castor fiber', 'mammals', ['rivier'], 5, 0.25, 5),
  s('otter', 'Otter', 'Eurasian otter', 'Lutra lutra', 'mammals', ['laagveen'], 6, 0.2, 2),
  s('levendbarende-hagedis', 'Levendbarende hagedis', 'Viviparous lizard', 'Zootoca vivipara', 'reptiles', [...HEATH, 'hoogveen'], 5, 0.95, 6),
  s('heikikker', 'Heikikker', 'Moor frog', 'Rana arvalis', 'reptiles', ['heide', 'hoogveen', 'laagveen'], 3, 0.97, 5),
  s('ringslang', 'Ringslang', 'Grass snake', 'Natrix helvetica', 'reptiles', WET, 5, 0.95, 4),
  s('heideblauwtje', 'Heideblauwtje', 'Silver-studded blue', 'Plebejus argus', 'insects', ['heide', 'hoogveen'], 7, 0.98, 6),
  s('grote-vuurvlinder', 'Grote vuurvlinder', 'Large copper', 'Lycaena dispar', 'insects', ['laagveen'], 7, 0.98, 1),
  s('zandloopkever', 'Zandloopkever', 'Green tiger beetle', 'Cicindela campestris', 'insects', HEATH, 5, 0.97, 6),
  s('viervlek', 'Viervlek', 'Four-spotted chaser', 'Libellula quadrimaculata', 'insects', ['laagveen', 'hoogveen', 'heide'], 6, 0.97, 7),
  s('struikhei', 'Struikhei', 'Heather', 'Calluna vulgaris', 'plants', HEATH, 8, 0.7, 9),
  s('ronde-zonnedauw', 'Ronde zonnedauw', 'Round-leaved sundew', 'Drosera rotundifolia', 'plants', ['heide', 'hoogveen', 'laagveen'], 7, 0.85, 5),
  s('klokjesgentiaan', 'Klokjesgentiaan', 'Marsh gentian', 'Gentiana pneumonanthe', 'plants', ['heide'], 8, 0.95, 3),
  s('dotterbloem', 'Dotterbloem', 'Marsh marigold', 'Caltha palustris', 'plants', WET, 4, 0.9, 7),
  s('vliegenzwam', 'Vliegenzwam', 'Fly agaric', 'Amanita muscaria', 'fungi', ['bos', 'heide'], 10, 0.98, 7),
  s('eekhoorntjesbrood', 'Eekhoorntjesbrood', 'Penny bun', 'Boletus edulis', 'fungi', ['bos'], 9, 0.97, 4),
];

export const speciesFor = (type: AreaType) => SPECIES.filter((x) => x.habitats.includes(type));

/** Relatieve kans op een waarneming in een maand (1–12). */
export function monthWeight(entry: Entry, month: number) {
  const distance = Math.min(Math.abs(month - entry.peak), 12 - Math.abs(month - entry.peak));
  return 1 - entry.seasonal + entry.seasonal * Math.exp(-(distance ** 2) / 2.6);
}

export function recordsFor(slug: string, type: AreaType, from: string, until: string, position: (roll: number) => LatLon): SpeciesRecord[] {
  const out: SpeciesRecord[] = [];
  for (const entry of speciesFor(type)) {
    const random = seeded(`records:${slug}:${entry.id}`);
    // Weeksgewijs van het begin af, zodat oudere waarnemingen niet veranderen.
    for (let week = from; week <= until; week = addDays(week, 7)) {
      const chance = (entry.common / 11) * monthWeight(entry, monthOf(week));
      const roll = random.next();
      const day = addDays(week, Math.floor(random.next() * 7));
      const count = 1 + Math.floor(random.next() ** 3 * entry.common * 2);
      const at = position(random.next());
      if (roll < chance && day <= until) out.push({ species: entry.id, date: day, count, position: at });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
