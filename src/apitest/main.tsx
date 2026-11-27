// Alleen voor lokaal testen (npm run dev → /apitest.html). Zit niet in de productiebuild.
// Roept externe API's rechtstreeks vanuit de browser aan, zonder guarded(): niet deployen.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import './style.css';
import OpenMeteo from './OpenMeteo';
import SoilGrids from './SoilGrids';
import Natura from './Natura';
import Bro from './Bro';
import Combine from './Combine';
import { ErrorBoundary, type Loc } from './shared';

const TABS = [
  ['Open-Meteo', OpenMeteo],
  ['SoilGrids', SoilGrids],
  ['Natura 2000', Natura],
  ['BRO grondwater', Bro],
  ['Combineren', Combine],
] as const;

function App() {
  const [tab, setTab] = useState(0);
  const [loc, setLoc] = useState<Loc>({ lat: 51.566, lon: 5.265 }); // Kampina
  const Panel = TABS[tab][1];
  const set = (key: keyof Loc, v: string) => {
    if (v !== '' && Number.isFinite(+v)) setLoc({ ...loc, [key]: +v });
  };
  return (
    <main>
      <h1>API-verkenner</h1>
      <div className="row">
        <label>Breedte <input type="number" step="0.001" value={loc.lat} onChange={(e) => set('lat', e.target.value)} /></label>
        <label>Lengte <input type="number" step="0.001" value={loc.lon} onChange={(e) => set('lon', e.target.value)} /></label>
        <span className="muted">Klik op een kaart om de locatie te kiezen. Die geldt voor alle tabbladen.</span>
      </div>
      <nav>
        {TABS.map(([name], i) => (
          <button key={name} className={i === tab ? 'on' : ''} onClick={() => setTab(i)}>{name}</button>
        ))}
      </nav>
      <ErrorBoundary key={tab}><Panel loc={loc} setLoc={setLoc} /></ErrorBoundary>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
