// GBIF: waarnemingen rond het aangeklikte punt, per soortgroep.
import { useEffect, useState } from 'react';
import L from 'leaflet';
import { cached, fetchJson, takeSlot } from './cache';
import { GROUPS, gbifUrl, parseOccurrences, type Group, type Occurrences } from './sources';
import { MapView, Status, Table, useLoad, type PanelProps } from './shared';

const KEYS = Object.keys(GROUPS) as Group[];
type Result = Record<Group, Occurrences & { fetchedAt: number; url: string }>;

export default function Gbif({ loc, setLoc }: PanelProps) {
  const [km, setKm] = useState(1);
  const [shown, setShown] = useState<Group[]>(KEYS);
  const result = useLoad<Result>();

  useEffect(() => {
    const timer = setTimeout(() => result.run(async () => {
      const entries = await Promise.all(KEYS.map(async (group) => {
        const lat = loc.lat.toFixed(3);
        const lon = loc.lon.toFixed(3);
        const url = gbifUrl(group, +lat, +lon, km);
        const { data, fetchedAt } = await cached(`gbif:${group}:${lat},${lon},${km}`, 24 * 3_600_000, async () => {
          takeSlot('gbif', 30);
          return parseOccurrences(await fetchJson(url));
        });
        return [group, { ...data, fetchedAt, url }] as const;
      }));
      return Object.fromEntries(entries) as Result;
    }), 500);
    return () => clearTimeout(timer);
  }, [loc.lat, loc.lon, km]);

  return (
    <section>
      <div className="row">
        <label>Straal <select value={km} onChange={(e) => setKm(+e.target.value)}>
          {[0.5, 1, 2, 5, 10].map((n) => <option key={n} value={n}>{n} km</option>)}
        </select></label>
        {KEYS.map((g) => (
          <label key={g}>
            <input type="checkbox" checked={shown.includes(g)} onChange={() => setShown(shown.includes(g) ? shown.filter((x) => x !== g) : [...shown, g])} />
            <i className="dot" style={{ background: GROUPS[g].color }} />{GROUPS[g].label}
            {result.data && ` (${result.data[g].total.toLocaleString('nl-NL')})`}
          </label>
        ))}
        <span className="muted">Klik op de kaart voor een ander punt.</span>
      </div>
      <MapView loc={loc} setLoc={setLoc} fit deps={[result.data, shown, km, loc.lat, loc.lon]} layers={(g) => {
        L.circle([loc.lat, loc.lon], { radius: km * 1000, color: '#555', weight: 1, fill: false, interactive: false }).addTo(g);
        for (const group of shown) {
          result.data?.[group].points.forEach((p) => {
            const popup = document.createElement('div');
            popup.textContent = `${p.name} · ${p.date || 'datum onbekend'}`;
            L.circleMarker([p.lat, p.lon], {
              radius: 5, color: '#fff', weight: 1, fillColor: GROUPS[group].color, fillOpacity: 0.9, bubblingMouseEvents: false,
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
            {!d.total ? <p>Geen waarnemingen in de afgelopen 10 jaar binnen {km} km.</p> : (
              <>
                <p>
                  {d.total.toLocaleString('nl-NL')} waarnemingen in 10 jaar; hieronder {d.sampled} daarvan (geen selectie op datum).
                  Nieuwste in deze set: {d.latest || 'onbekend'}. Licenties: {d.licences.map(([l, n]) => `${l} (${n})`).join(', ')}.
                </p>
                <div className="tall"><Table head={['Soort', 'Aantal in deze set']} rows={d.species} /></div>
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
