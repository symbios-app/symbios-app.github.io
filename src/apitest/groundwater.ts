// Standen van putten ophalen voor de grondwaterkaart.
import { cached, fetchJson, takeSlot } from './cache';
import { keep } from './idb';
import { parseWellFeatures } from './sources';
import { joinSeries, latestFromCsv, type Candidate } from './wellSeries';
import type { Level } from './waterEstimate';

export { YEAR, estimate, farthest, type Level } from './waterEstimate';

const PDOK = 'https://api.pdok.nl/tno/bro-grondwatermonitoring-in-samenhang-karakteristieken/ogc/v1/collections';
const CSV = 'https://publiek.broservices.nl/gm/gld/v1/seriesAsCsv';

/** Alle objecten van een PDOK-collectie in het vlak (hooguit 4 pagina's van 1000). */
async function items(collection: string, bbox: string) {
  let url: string | undefined = `${PDOK}/${collection}/items?f=json&limit=1000&bbox=${bbox}`;
  const features: any[] = [];
  for (let page = 0; url && page < 4; page++) {
    takeSlot('pdok-gmw', 30);
    const json: any = await fetchJson(url);
    features.push(...json.features);
    url = json.links?.find((l: any) => l.rel === 'next')?.href;
  }
  return { features, complete: !url };
}

/** Putten in het vlak die een meetreeks hebben: drie lijsten, een dag bewaard. */
export async function candidates(bbox: string) {
  const { data, fetchedAt } = await cached(`reeksen:${bbox}`, 24 * 3_600_000, async () => {
    const [wells, tubes, series] = await Promise.all(
      ['gm_gmw', 'gm_gmw_monitoringtube', 'gm_gld'].map((c) => items(c, bbox)));
    const parsed = parseWellFeatures({ features: wells.features });
    return {
      found: joinSeries(parsed, tubes.features, series.features),
      total: parsed.length,
      complete: wells.complete && tubes.complete && series.complete,
    };
  });
  return { ...data, fetchedAt };
}

/** De BRO-server weigert snelle reeksen aanvragen (429): even wachten en opnieuw. */
async function csv(id: string) {
  for (const wait of [1500, 4000, 0]) {
    const response = await fetch(`${CSV}/${id}`, { signal: AbortSignal.timeout(60_000) });
    if (response.ok) return response.text();
    if (response.status !== 429 || !wait) throw new Error(`HTTP ${response.status}`);
    await new Promise((done) => setTimeout(done, wait));
  }
  throw new Error('onbereikbaar');
}

/** Laatste stand van een reeks, een dag bewaard. */
const levelOf = (c: Candidate) => keep(`stand:${c.gld}`, 24 * 3_600_000, async (): Promise<Level | null> => {
  const latest = latestFromCsv(await csv(c.gld));
  return latest ? { id: c.id, lat: c.lat, lon: c.lon, v: +(c.ground! - latest.nap).toFixed(2), t: latest.t } : null;
});

/** Vier tegelijk; meldt tussentijds wat er binnen is. */
export async function loadLevels(
  wells: Candidate[], onProgress: (found: Level[], done: number) => void, stopped: () => boolean,
) {
  const queue = [...wells];
  const found: Level[] = [];
  let done = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let w = queue.shift(); w && !stopped(); w = queue.shift()) {
      const level = await levelOf(w).catch(() => null);
      if (level) found.push(level);
      done++;
      if (!stopped() && (done % 5 === 0 || done === wells.length)) onProgress([...found], done);
    }
  }));
}
