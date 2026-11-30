// De enige plek waar de app aan een gegevensbron vastzit. Een echte bron (via de Worker) kan hier later
// de voorbeeldbron vervangen, per variabele of in zijn geheel.
import { health, type Health, type ScoreInput } from '../../shared/score';
import { mockProvider } from './mock/provider';
import type { Area, DataProvider } from './types';
import { VARIABLES, VARIABLE_IDS } from './variables';

export const data: DataProvider = mockProvider();

export async function healthOf(provider: DataProvider, slug: string): Promise<Health & { updated_at: string }> {
  const series = await Promise.all(VARIABLE_IDS.map((id) => provider.getSeries(slug, id)));
  const inputs: ScoreInput[] = series.flatMap((s) =>
    s.reference ? [{ theme: VARIABLES[s.variable].theme, variable: s.variable, reference: s.reference, points: s.points }] : []);
  const updated_at = series[0].updated_at;
  return { ...health(inputs, updated_at), updated_at };
}

export type AreaSummary = { area: Area; health: Health & { updated_at: string } };

let summaries: Promise<AreaSummary[]> | undefined;

/** Laat de browser tussendoor tekenen en op invoer reageren. */
const breathe = () => new Promise((done) => setTimeout(done, 0));

async function summarise() {
  const out: AreaSummary[] = [];
  for (const area of await data.listAreas()) {
    await breathe();
    out.push({ area, health: await healthOf(data, area.slug) });
  }
  return out;
}

/** Alle gebieden met hun score, voor kaarten en lijsten. */
export function areaSummaries(): Promise<AreaSummary[]> {
  summaries ??= summarise();
  summaries.catch(() => { summaries = undefined; });
  return summaries;
}
