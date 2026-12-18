// Zoeken op naam van een natuurgebied of op plaats/adres. Natuurgebieden komen eerst (in Nederland en de WDPA), dan bij
// een land of provincie de grootste natuurgebieden daarin, dan plaatsen van groot naar klein. Enter kiest het bovenste.
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useLocale, useMessages } from '../../app/preferences';
import {
  NATURA_NAMES, PARK_NAMES, areaPath, isLarge, matchOf, natureIn, naturaRef, parkRef, plain, searchNature, searchPlaces, type FoundArea, type Place,
} from '../../data/areas';

export { plain };

export function matchAreas(query: string, limit = 6): FoundArea[] {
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

/**
 * Wat er bij een zoekterm gevonden is; `region` = de grootste natuurgebieden van het land of de provincie bovenaan de
 * plaatsen. Heet dat land of die provincie precies zo als de zoekterm, dan staan die natuurgebieden vooraan (`first`):
 * wie "Costa Rica" zoekt, bedoelt het land, niet een gebied elders met die woorden in de naam.
 */
export type Found = {
  query: string; areas: FoundArea[]; region: { place: Place; areas: FoundArea[]; first: boolean } | null; places: Place[]; failed: boolean;
};

/** Alles voor één zoekterm. Eén bron die faalt, houdt de rest niet tegen. */
export async function searchAll(query: string): Promise<Found> {
  const [places, named] = await Promise.allSettled([searchPlaces(query), searchNature(query)]);
  const found = places.status === 'fulfilled' ? places.value : [];
  const top = found[0];
  const inRegion = top && top.rank <= 1 ? await natureIn(top).catch(() => []) : [];
  const own = matchAreas(query);
  const areas = [...own, ...(named.status === 'fulfilled' ? named.value : [])]
    .filter((a, i, all) => all.findIndex((b) => b.ref === a.ref) === i).slice(0, 6);
  const region = inRegion.filter((a) => !areas.some((b) => b.ref === a.ref));
  // Een natuurgebied dat precies zo heet, blijft vooraan.
  const first = !!top && matchOf(top.name, query) === 0 && !areas.some((a) => matchOf(a.name, query) === 0);
  return { query, areas, region: region.length ? { place: top!, areas: region, first } : null, places: found, failed: places.status === 'rejected' };
}

/** Het bovenste resultaat: een natuurgebied, anders een natuurgebied in het land, anders de grootste plaats. */
export const topOf = (found: Pick<Found, 'areas' | 'region' | 'places'>): { area: FoundArea } | { place: Place } | null => {
  const area = found.region?.first ? found.region.areas[0] : found.areas[0] ?? found.region?.areas[0];
  if (area) return { area };
  return found.places[0] ? { place: found.places[0] } : null;
};

/**
 * Met `onArea` kiest een klik op een natuurgebied het uit, in plaats van er heen te gaan. `placeholder` toont een
 * voorbeeldtekst in het veld (het label blijft voor schermlezers). `largeOnMap`: een land of provincie gaat naar de kaart.
 */
export default function PlaceSearch({ onPlace, onArea, placeholder, largeOnMap = false }: {
  onPlace: (place: Place) => void; onArea?: (ref: string) => void; placeholder?: string; largeOnMap?: boolean;
}) {
  const t = useMessages();
  const e = t.explore;
  const locale = useLocale();
  const navigate = useNavigate();
  const countries = useMemo(() => {
    try {
      return new Intl.DisplayNames([locale], { type: 'region' });
    } catch {
      return null;
    }
  }, [locale]);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<Found | null>(null);
  // Enter gedrukt voordat er antwoord was: kiezen zodra het er is.
  const [waiting, setWaiting] = useState<string | null>(null);
  const q = query.trim();
  const local = useMemo(() => matchAreas(q), [q]);

  useEffect(() => {
    if (q.length < 3) return;
    let current = true;
    // Even wachten tot de gebruiker klaar is met typen, om de diensten te sparen; na Enter meteen.
    const timer = setTimeout(() => {
      void searchAll(q).then((found) => { if (current) setResult(found); });
    }, waiting === q ? 0 : 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q, waiting]);

  const ready = q.length < 3 || result?.query === q;
  const found: Found = result?.query === q ? result : { query: q, areas: local, region: null, places: [], failed: false };

  const chooseArea = (ref: string) => {
    setQuery('');
    setWaiting(null);
    if (onArea) onArea(ref);
    else navigate(areaPath(ref));
  };
  const choosePlace = (place: Place) => {
    setQuery('');
    setWaiting(null);
    onPlace(place);
  };
  const chooseTop = (from: Found) => {
    const top = topOf(from);
    if (!top) return;
    if ('area' in top) chooseArea(top.area.ref);
    else choosePlace(top.place);
  };

  // Het antwoord op een Enter is binnen.
  useEffect(() => {
    if (waiting && result?.query === waiting && waiting === q) chooseTop(result);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, waiting, q]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (q.length < 2) return;
    if (ready) chooseTop(found);
    else setWaiting(q);
  };

  const top = topOf(found);
  const isTop = (key: string) => !!top && ('area' in top ? top.area.ref === key : `${top.place.name}-${top.place.lat}` === key);
  const areaItem = (a: FoundArea) => {
    const content = <><span>{a.name}</span><small>{a.designation ?? t.kinds[a.kind]}{isTop(a.ref) && <kbd className="search-enter" aria-hidden="true">↵</kbd>}</small></>;
    return (
      <li key={a.ref}>
        {onArea ? <button type="button" onClick={() => chooseArea(a.ref)}>{content}</button>
          : <Link to={areaPath(a.ref)} onClick={() => setQuery('')}>{content}</Link>}
      </li>
    );
  };
  const regionList = found.region && (
    <>
      <h3>{e.areasIn(found.region.place.name.split(',')[0])}</h3>
      <ul>{found.region.areas.map(areaItem)}</ul>
    </>
  );
  const placeLabel = (p: Place) => (p.country ? countries?.of(p.country) ?? p.country : p.type);
  const searching = q.length >= 3 && !ready;

  return (
    <form className="placesearch" role="search" onSubmit={submit}>
      <label className="field">
        <span>{e.search}</span>
        <input className="input" type="search" autoComplete="off" enterKeyHint="search" placeholder={placeholder} value={query}
          onChange={(ev) => setQuery(ev.target.value)} />
      </label>
      {q.length >= 2 && (
        <div className="results">
          {found.region?.first && regionList}
          {found.areas.length > 0 && (
            <>
              <h3>{e.areas}</h3>
              <ul>{found.areas.map(areaItem)}</ul>
            </>
          )}
          {found.region && !found.region.first && regionList}
          {found.places.length > 0 && (
            <>
              <h3>{e.places}</h3>
              <ul>
                {found.places.map((p) => {
                  const key = `${p.name}-${p.lat}`;
                  return (
                    <li key={key}>
                      <button type="button" onClick={() => choosePlace(p)}>
                        <span>{p.name}</span>
                        <small>{largeOnMap && isLarge(p) ? `${placeLabel(p)} · ${e.onMap}` : placeLabel(p)}{isTop(key) && <kbd className="search-enter" aria-hidden="true">↵</kbd>}</small>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <p className="muted small" role="status">
            {searching || waiting === q ? e.searching
              : found.failed ? e.searchFailed
                : !found.areas.length && !found.places.length && !found.region && q.length >= 3 ? e.nothing : top ? e.enterHint : ''}
          </p>
        </div>
      )}
    </form>
  );
}
