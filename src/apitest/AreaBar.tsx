// Mijn gebieden: een Natura 2000-gebied volgen, zelf tekenen, en alle gegevens tot dat gebied beperken.
import { useEffect, useState } from 'react';
import natura from './data/natura-namen.json';
import { activeArea, addArea, centreOf, closeRing, removeArea, update, useAreas, type Area } from './areas';
import { fetchJson } from './cache';
import { crossesItself, type Polygon } from './geo';
import { clearKept, keptCount } from './idb';
import type { Loc } from './shared';

const NATURA = 'https://api.pdok.nl/rvo/natura2000/ogc/v1/collections/natura2000/items';

export async function followNatura(name: string): Promise<Area> {
  const json = await fetchJson(`${NATURA}?f=json&limit=100&naam_n2k=${encodeURIComponent(name)}`);
  const polygons: Polygon[] = json.features.flatMap(({ geometry }: any) =>
    (geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates]));
  if (!polygons.length) throw new Error(`Geen Natura 2000-gebied met de naam "${name}".`);
  return addArea(name, 'natura', polygons);
}

export default function AreaBar({ setLoc }: { setLoc: (l: Loc) => void }) {
  const state = useAreas();
  const area = activeArea(state);
  const [natureName, setNatureName] = useState('');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [kept, setKept] = useState(0);
  useEffect(() => { keptCount().then(setKept); }, [state, message]);

  const show = (a: Area | null) => { if (a) setLoc(centreOf(a)); };
  const select = (id: string) => {
    update({ activeId: id, only: id ? state.only : false });
    show(state.areas.find((a) => a.id === id) ?? null);
  };
  const follow = async () => {
    const match = natura.items.find((n) => n.name.toLowerCase() === natureName.trim().toLowerCase());
    if (!match) return setMessage('Kies een naam uit de lijst.');
    setMessage('Grens ophalen…');
    try {
      show(await followNatura(match.name));
      setNatureName('');
      setMessage('');
    } catch (e) {
      setMessage((e as Error).message);
    }
  };
  const finish = () => {
    const ring = closeRing(state.drawing!);
    if (crossesItself(ring)) return setMessage('De rand kruist zichzelf. Haal punten weg of begin opnieuw.');
    show(addArea(name.trim() || `Eigen gebied ${state.areas.length + 1}`, 'getekend', [[ring]]));
    setName('');
    setMessage('');
  };

  return (
    <div className="areabar">
      <div className="row">
        <label>★ Mijn gebieden <select value={state.activeId} onChange={(e) => select(e.target.value)}>
          <option value="">– geen –</option>
          {state.areas.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.ha.toLocaleString('nl-NL')} ha)</option>)}
        </select></label>
        <label className={state.only ? 'only on' : 'only'}>
          <input type="checkbox" checked={state.only} disabled={!area} onChange={() => { update({ only: !state.only }); show(area); }} />
          Alleen gegevens uit dit gebied
        </label>
        {area && <button onClick={() => show(area)}>Toon op kaart</button>}
        {area && <button onClick={() => removeArea(area.id)}>Niet meer volgen</button>}
      </div>
      {state.drawing ? (
        <div className="row drawing">
          <b>Tekenen:</b> klik op de kaart om hoekpunten te zetten ({state.drawing.length}).
          <input placeholder="Naam van het gebied" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="go" disabled={state.drawing.length < 3} onClick={finish}>Klaar en volgen</button>
          <button disabled={!state.drawing.length} onClick={() => update({ drawing: state.drawing!.slice(0, -1) })}>Punt terug</button>
          <button onClick={() => { update({ drawing: null }); setMessage(''); }}>Annuleren</button>
        </div>
      ) : (
        <div className="row">
          <input list="natura-namen" aria-label="Natura 2000-gebied" placeholder="Natura 2000-gebied…" size={28}
            value={natureName} onChange={(e) => setNatureName(e.target.value)} />
          <datalist id="natura-namen">{natura.items.map((n) => <option key={n.name} value={n.name} />)}</datalist>
          <button onClick={follow}>Volg gebied</button>
          <button onClick={() => { update({ drawing: [], only: false }); setMessage(''); }}>Teken eigen gebied</button>
          {kept > 0 && (
            <span className="muted">
              {kept} antwoorden bewaard in je browser <button onClick={() => clearKept().then(() => { setKept(0); update({}); })}>Wissen en verversen</button>
            </span>
          )}
        </div>
      )}
      {message && <p className="muted">{message}</p>}
    </div>
  );
}
