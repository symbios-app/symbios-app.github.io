// Zoeken op naam van een natuurgebied of op plaats/adres.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useLocale, useMessages } from '../../app/preferences';
import { NATURA_NAMES, PARK_NAMES, areaPath, naturaRef, parkRef, searchPlaces, type Place } from '../../data/areas';

/** Zoeken zonder op hoofdletters of accenten te letten. */
export const plain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function matchAreas(query: string, limit = 6) {
  const q = plain(query.trim());
  if (q.length < 2) return [];
  return [
    ...NATURA_NAMES.map((name) => ({ name, ref: naturaRef(name), kind: 'natura2000' as const })),
    ...PARK_NAMES.map((name) => ({ name, ref: parkRef(name), kind: 'park' as const })),
  ]
    .filter((a) => plain(a.name).includes(q))
    // Wat met de zoekterm begint, komt eerst.
    .sort((a, b) => Number(!plain(a.name).startsWith(q)) - Number(!plain(b.name).startsWith(q)) || a.name.localeCompare(b.name, 'nl'))
    .slice(0, limit);
}

/** Met `onArea` kiest een klik op een natuurgebied het uit, in plaats van er heen te gaan. */
/** `placeholder` toont een voorbeeldtekst in het veld (het label blijft voor schermlezers). */
export default function PlaceSearch({ onPlace, onArea, placeholder }: { onPlace: (place: Place) => void; onArea?: (ref: string) => void; placeholder?: string }) {
  const t = useMessages();
  const locale = useLocale();
  const countries = useMemo(() => {
    try {
      return new Intl.DisplayNames([locale], { type: 'region' });
    } catch {
      return null;
    }
  }, [locale]);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ query: string; places: Place[]; failed: boolean }>({ query: '', places: [], failed: false });
  const q = query.trim();
  const areas = useMemo(() => matchAreas(q), [q]);

  useEffect(() => {
    if (q.length < 3) return;
    let current = true;
    // Even wachten tot de gebruiker klaar is met typen, om de dienst te sparen.
    const timer = setTimeout(() => {
      searchPlaces(q).then(
        (places) => { if (current) setResult({ query: q, places, failed: false }); },
        () => { if (current) setResult({ query: q, places: [], failed: true }); },
      );
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q]);

  const searching = q.length >= 3 && result.query !== q;
  const places = result.query === q ? result.places : [];

  return (
    <div className="placesearch">
      <label className="field">
        <span>{t.explore.search}</span>
        <input className="input" type="search" autoComplete="off" placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {q.length >= 2 && (
        <div className="results">
          {areas.length > 0 && (
            <>
              <h3>{t.explore.areas}</h3>
              <ul>
                {areas.map((a) => (
                  <li key={a.ref}>
                    {onArea ? (
                      <button type="button" onClick={() => { onArea(a.ref); setQuery(''); }}><span>{a.name}</span><small>{t.kinds[a.kind]}</small></button>
                    ) : <Link to={areaPath(a.ref)}><span>{a.name}</span><small>{t.kinds[a.kind]}</small></Link>}
                  </li>
                ))}
              </ul>
            </>
          )}
          {places.length > 0 && (
            <>
              <h3>{t.explore.places}</h3>
              <ul>
                {places.map((p) => (
                  <li key={`${p.name}-${p.lat}`}>
                    <button type="button" onClick={() => { onPlace(p); setQuery(''); }}><span>{p.name}</span><small>{p.country ? countries?.of(p.country) ?? p.country : p.type}</small></button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="muted small" role="status">
            {searching ? t.explore.searching
              : result.failed && result.query === q ? t.explore.searchFailed
                : !areas.length && !places.length && q.length >= 3 ? t.explore.nothing : ''}
          </p>
        </div>
      )}
    </div>
  );
}
