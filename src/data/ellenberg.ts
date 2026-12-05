// De Ellenberg-waarden (public/data/ellenberg.json, gemaakt met scripts/ellenberg.mjs) worden pas geladen als ze
// nodig zijn: ±80 kB.
import type { EllenbergTable } from '../../shared/ellenberg';

let table: Promise<EllenbergTable> | null = null;

export function loadEllenberg(): Promise<EllenbergTable> {
  table ??= fetch('/data/ellenberg.json')
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<{ species: EllenbergTable }>;
    })
    .then((j) => j.species)
    .catch((e) => { table = null; throw e; });
  return table;
}
