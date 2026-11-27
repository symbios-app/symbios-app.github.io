// GBIF: waarnemingen rond het aangeklikte punt, of alles binnen je gevolgde gebied.
import { useEffect, useState } from 'react';
import L from 'leaflet';
import { focusArea, type Area } from './areas';
import { cached, fetchJson, takeSlot } from './cache';
import { contains, toWkt } from './geo';
import { keep } from './idb';
import { GROUPS, gbifAreaUrl, gbifUrl, parseOccurrences, type Group, type Occurrences } from './sources';
import { MapView, Status, Table, useLoad, type PanelProps } from './shared';

const KEYS = Object.keys(GROUPS) as Group[];
const PAGES = 5; // hooguit 5 × 300 waarnemingen per groep
type Found = Occurrences & { fetchedAt: number; url: string; complete: boolean };
type Result = Record<Group, Found>;

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Eén pagina, 24 uur bewaard. GBIF weigert snelle reeksen (429): rustig aan en opnieuw proberen. */
const page = (key: string, url: string) => keep(key, 24 * 3_600_000, async () => {
  for (const wait of [5000, 15_000]) {
    takeSlot('gbif', 30);
    try {
      await pause(700);
      const { results, count, endOfRecords } = await fetchJson(url);
      return { results, count, endOfRecords };
    } catch (e) {
      if (!(e as Error).message.startsWith('De limiet')) throw e;
      await pause(wait);
    }
  }
  takeSlot('gbif', 30);
  return fetchJson(url);
});

/** Alle waarnemingen binnen het gebied (bladert door tot het maximum). */
async function inArea(group: Group, area: Area): Promise<Found> {
  const wkt = toWkt(area.polygons);
  const url = gbifAreaUrl(group, wkt, 0);
  const results: any[] = [];
  let total = 0;
  let complete = false;
  for (let n = 0; n < PAGES && !complete; n++) {
    const json = await page(`gbif:${group}:${area.id}:${n}`, gbifAreaUrl(group, wkt, n * 300));
    results.push(...json.results);
    total = json.count;
    complete = json.endOfRecords;
  }
  // GBIF zoekt op een vereenvoudigde rand; hier tellen alleen punten binnen de echte grens.
  const inside = results.filter((r) => contains(area.polygons, r.decimalLatitude, r.decimalLongitude));
  return { ...parseOccurrences({ results: inside, count: complete ? inside.length : total }), fetchedAt: Date.now(), url, complete };
}

export default function Gbif({ loc, setLoc }: PanelProps) {
  const area = focusArea();
  const [km, setKm] = useState(1);
  const [shown, setShown] = useState<Group[]>(KEYS);
  const result = useLoad<Result>();

  useEffect(() => {
    const timer = setTimeout(() => result.run(async () => {
      const entries: [Group, Found][] = [];
      for (const group of KEYS) {
        if (area) {
          entries.push([group, await inArea(group, area)]);
          continue;
        }
        const lat = loc.lat.toFixed(3);
        const lon = loc.lon.toFixed(3);
        const url = gbifUrl(group, +lat, +lon, km);
        const { data, fetchedAt } = await cached(`gbif:${group}:${lat},${lon},${km}`, 24 * 3_600_000, async () => {
          takeSlot('gbif', 30);
          return parseOccurrences(await fetchJson(url));
        });
        entries.push([group, { ...data, fetchedAt, url, complete: data.total <= data.sampled }]);
      }
      return Object.fromEntries(entries) as Result;
    }), 500);
    return () => clearTimeout(timer);
  }, area ? [area.id] : [loc.lat, loc.lon, km]);

  return (
    <section>
      <div className="row">
        {!area && (
          <label>Straal <select value={km} onChange={(e) => setKm(+e.target.value)}>
            {[0.5, 1, 2, 5, 10].map((n) => <option key={n} value={n}>{n} km</option>)}
          </select></label>
        )}
        {KEYS.map((g) => (
          <label key={g}>
            <input type="checkbox" checked={shown.includes(g)} onChange={() => setShown(shown.includes(g) ? shown.filter((x) => x !== g) : [...shown, g])} />
            <i className="dot" style={{ background: GROUPS[g].color }} />{GROUPS[g].label}
            {result.data && ` (${result.data[g].total.toLocaleString('nl-NL')})`}
          </label>
        ))}
        <span className="muted">{area ? `Alles binnen ${area.name}, afgelopen 10 jaar.` : 'Klik op de kaart voor een ander punt.'}</span>
      </div>
      <MapView loc={loc} setLoc={setLoc} fit deps={[result.data, shown, km, loc.lat, loc.lon]} layers={(g) => {
        if (!area) L.circle([loc.lat, loc.lon], { radius: km * 1000, color: '#555', weight: 1, fill: false, interactive: false }).addTo(g);
        const renderer = L.canvas({ padding: 0.5 });
        for (const group of shown) {
          result.data?.[group].points.forEach((p) => {
            const popup = document.createElement('div');
            popup.textContent = `${p.name} · ${p.date || 'datum onbekend'}`;
            L.circleMarker([p.lat, p.lon], {
              renderer, radius: 5, color: '#fff', weight: 1, fillColor: GROUPS[group].color, fillOpacity: 0.9, bubblingMouseEvents: false,
            }).bindPopup(popup).addTo(g);
          });
        }
      }} />
      <Status busy={result.busy} error={result.error} />
      {result.data && shown.map((group) => {
        const d = result.data![group];
        return (
          <div className="box" key={group}>
            <h3>{GROUPS[group].label}</h3>
            {!d.total ? <p>Geen waarnemingen in de afgelopen 10 jaar {area ? 'in dit gebied' : `binnen ${km} km`}.</p> : (
              <>
                <p>
                  <b>{d.species.length}</b> soorten in {d.sampled.toLocaleString('nl-NL')} waarnemingen
                  {d.complete ? ' (alles).' : ` van ongeveer ${d.total.toLocaleString('nl-NL')} (niet alles opgehaald, geen selectie op datum).`}{' '}
                  Nieuwste: {d.latest || 'onbekend'}. Licenties: {d.licences.map(([l, n]) => `${l} (${n})`).join(', ')}.
                </p>
                <div className="tall"><Table head={['Soort', 'Waarnemingen']} rows={d.species} /></div>
                <p className="muted"><a href={d.url} target="_blank" rel="noreferrer">Bronaanvraag</a> · opgehaald {new Date(d.fetchedAt).toLocaleDateString('nl-NL')}</p>
              </>
            )}
          </div>
        );
      })}
      <p className="muted">
        Bron: <a href="https://www.gbif.org/">GBIF.org</a>; elke waarneming heeft de licentie van zijn dataset (CC0, CC BY of CC BY-NC).
        Aantallen zeggen vooral hoeveel er gekeken is, niet hoeveel er leeft.
      </p>
    </section>
  );
}
