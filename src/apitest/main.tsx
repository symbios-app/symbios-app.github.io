// API-testpagina op /developers/api-test. Roept externe API's rechtstreeks vanuit de browser aan, zonder guarded():
// een tijdelijke uitzondering, zie docs/decisions/002-api-verkenner.md.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import './style.css';
import OpenMeteo from './OpenMeteo';
import SoilGrids from './SoilGrids';
import Natura from './Natura';
import Bro from './Bro';
import Combine from './Combine';
import Air from './Air';
import Wells from './Wells';
import Gbif from './Gbif';
import Bgt from './Bgt';
import Knmi from './Knmi';
import Search from './Search';
import AreaBar from './AreaBar';
import { centreOf, focusArea, useAreas } from './areas';
import { ErrorBoundary, type Loc } from './shared';
import type { Well } from './sources';
import { account, seesDeveloperPages, startAccount } from '../data/remote/account';

const TABS = [
  ['Open-Meteo', OpenMeteo],
  ['SoilGrids', SoilGrids],
  ['Natura 2000', Natura],
  ['BRO grondwater', Bro],
  ['Peilbuizen', Wells],
  ['Luchtmeetnet', Air],
  ['Biodiversiteit', Gbif],
  ['Bostype (BGT)', Bgt],
  ['KNMI', Knmi],
  ['Combineren', Combine],
] as const;

function App() {
  const [tab, setTab] = useState(0);
  const [loc, setLoc] = useState<Loc>(() => {
    const area = focusArea();
    return area ? centreOf(area) : { lat: 51.566, lon: 5.265 }; // Kampina
  });
  const focus = focusArea(useAreas());
  const Panel = TABS[tab][1];
  const [well, setWell] = useState<Well | null>(null);
  const openWell = (w: Well) => {
    setWell(w);
    setLoc({ lat: w.lat, lon: w.lon });
    setTab(TABS.findIndex(([, c]) => c === Bro));
  };
  const choose = (i: number) => { setWell(null); setTab(i); };
  const set = (key: keyof Loc, v: string) => {
    if (v !== '' && Number.isFinite(+v)) setLoc({ ...loc, [key]: +v });
  };
  return (
    <main>
      <p><a href="/developers">Terug naar Symbios</a></p>
      <h1>API-verkenner</h1>
      <div className="row">
        <label>Breedte <input type="number" step="0.001" value={loc.lat} onChange={(e) => set('lat', e.target.value)} /></label>
        <label>Lengte <input type="number" step="0.001" value={loc.lon} onChange={(e) => set('lon', e.target.value)} /></label>
        <span className="muted">Klik op een kaart om de locatie te kiezen. Die geldt voor alle tabbladen.</span>
      </div>
      <Search onPick={setLoc} />
      <AreaBar setLoc={setLoc} />
      <nav>
        {TABS.map(([name], i) => (
          <button key={name} className={i === tab ? 'on' : ''} onClick={() => choose(i)}>{name}</button>
        ))}
      </nav>
      <ErrorBoundary key={`${tab}|${focus?.id ?? ''}`}>
        {Panel === Bro ? <Bro loc={loc} setLoc={setLoc} initialWell={well} /> : <Panel loc={loc} setLoc={setLoc} openWell={openWell} />}
      </ErrorBoundary>
    </main>
  );
}

/** Alleen voor beheerders en ontwikkelaars (docs/decisions/030-developers-alleen-voor-ontwikkelaars.md). */
function Gate() {
  const state = account.use();
  useEffect(() => { void startAccount(); }, []);
  if (seesDeveloperPages(state)) return <App />;
  return (
    <main>
      <p><a href="/developers">Terug naar Symbios</a></p>
      <h1>API-verkenner</h1>
      <p role="status">
        {state.status === 'loading' ? 'Account laden…' : (
          <>Alleen voor ontwikkelaars. {state.status === 'in' ? 'Zet' : <><a href="/inloggen">Log in</a> en zet</>} in{' '}
            <a href="/mijn">Mijn Symbios</a> aan dat je ontwikkelaar bent.</>
        )}
      </p>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Gate />);
