// Zoekbalk: plaatsen en adressen via de PDOK Locatieserver, natuurgebieden uit een vaste lijst
// (de Locatieserver kent geen natuurgebieden).
import { useEffect, useState } from 'react';
import natura from './data/natura-namen.json';
import { cached, fetchJson, takeSlot } from './cache';
import { parsePlaces, type Place } from './sources';
import type { Loc } from './shared';

const areas: Place[] = natura.items.map(({ name, bbox: [s, w, n, e] }) => ({
  name, type: 'Natura 2000', lat: +((s + n) / 2).toFixed(5), lon: +((w + e) / 2).toFixed(5), view: [[s, w], [n, e]],
}));

export default function Search({ onPick }: { onPick: (l: Loc) => void }) {
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<Place[]>([]);
  const [error, setError] = useState('');
  const q = query.trim().toLowerCase();

  useEffect(() => {
    setPlaces([]);
    setError('');
    if (q.length < 3) return;
    let current = true;
    // Pas zoeken als er even niet getypt wordt.
    const timer = setTimeout(async () => {
      try {
        const { data } = await cached(`zoek:${q}`, 24 * 3_600_000, async () => {
          takeSlot('pdok-locatieserver', 15);
          const p = new URLSearchParams({ q, rows: '8', fl: 'weergavenaam,type,centroide_ll' });
          return parsePlaces(await fetchJson(`https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?${p}`));
        });
        if (current) setPlaces(data);
      } catch (e) {
        if (current) setError((e as Error).message);
      }
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [q]);

  const results = q.length < 3 ? [] : [...areas.filter((a) => a.name.toLowerCase().includes(q)).slice(0, 5), ...places];

  return (
    <div className="search">
      <input type="search" aria-label="Zoek plaats of natuurgebied" placeholder="Zoek plaats of natuurgebied…"
        value={query} onChange={(e) => setQuery(e.target.value)} />
      {(results.length > 0 || error) && (
        <ul>
          {results.map((r) => (
            <li key={`${r.type}:${r.name}`}>
              <button onClick={() => { onPick({ lat: r.lat, lon: r.lon, view: r.view }); setQuery(''); }}>
                {r.name} <span className="muted">{r.type}</span>
              </button>
            </li>
          ))}
          {error && <li className="error">{error}</li>}
        </ul>
      )}
    </div>
  );
}
