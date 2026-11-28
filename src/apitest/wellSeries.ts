// Pure koppeling van putten, peilbuizen en meetreeksen (PDOK) en het lezen van de BRO-reeks.
import type { Well } from './sources';

/** Een put met de meetreeks die het laatst is bijgewerkt; first/last in ms. */
export type Candidate = Well & { gld: string; first: number; last: number };

export const PERIODS: [label: string, days: number][] = [
  ['Laatste week', 7], ['Laatste maand', 31], ['Laatste 3 maanden', 92], ['Laatste half jaar', 183],
  ['Laatste jaar', 365], ['Laatste 2 jaar', 730], ['Laatste 5 jaar', 1826], ['Alle metingen', 0],
];

export const measuredWithin = (c: Candidate, days: number, now = Date.now()) => !days || now - c.last <= days * 86_400_000;

/** reeks → peilbuis (gm_gmw_monitoringtube_fk) → put (gmw_bro_id). */
export function joinSeries(wells: Well[], tubes: any[], series: any[]): Candidate[] {
  const byId = new Map(wells.map((w) => [w.id, w]));
  const tubeByKey = new Map(tubes.map((t) => [t.properties.gm_gmw_monitoringtube_pk, t.properties]));
  const best = new Map<string, Candidate & { tube: number }>();
  for (const { properties: p } of series) {
    const tube = tubeByKey.get(p.gm_gmw_monitoringtube_fk);
    const well = tube && byId.get(tube.gmw_bro_id);
    const last = Date.parse(p.research_last_date);
    // Zonder maaiveldhoogte is er geen diepte onder maaiveld te berekenen.
    if (!well || well.ground == null || !Number.isFinite(last)) continue;
    const current = best.get(well.id);
    if (current && (current.last > last || (current.last === last && current.tube <= tube.tube_number))) continue;
    best.set(well.id, { ...well, gld: p.bro_id, first: Date.parse(p.research_first_date), last, tube: tube.tube_number });
  }
  return [...best.values()].map(({ tube: _tube, ...c }) => c);
}

/** Laatste waarde (m NAP) uit de CSV van een reeks; kolommen heten "… Waarde [m]". */
export function latestFromCsv(csv: string): { t: number; nap: number } | null {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const columns = head.split(',').flatMap((name, i) => (name.includes('Waarde') ? [i] : []));
  let latest: { t: number; nap: number } | null = null;
  for (const line of lines) {
    const cells = line.split(',');
    const t = +cells[0];
    if (!Number.isFinite(t) || (latest && t <= latest.t)) continue;
    const raw = columns.map((i) => cells[i]).find((v) => v !== '' && v != null && Number.isFinite(+v));
    if (raw != null) latest = { t, nap: +raw };
  }
  return latest;
}
