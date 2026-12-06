// KNMI via onze eigen Worker (/api/knmi): de sleutel komt nooit in de browser.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { escapeHtml } from '../features/map/baseMap';
import { Chart, MapView, Status, Table, useLoad, type PanelProps } from './shared';

const LAYERS = { neerslag: 'Dagneerslag', verdamping: 'Verdamping (Makkink)', temperatuur: 'Gemiddelde dagtemperatuur', minimum: 'Minimumtemperatuur' };
const NL: L.LatLngBoundsExpression = [[50.7, 3.2], [53.7, 7.3]]; // zelfde uitsnede als de Worker
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function api(path: string) {
  const response = await fetch(path);
  const type = response.headers.get('content-type') ?? '';
  if (!type.includes('application/json')) throw new Error('De API is hier niet bereikbaar (alleen op de gepubliceerde site of met "npx wrangler dev").');
  const json = await response.json();
  if (!response.ok) throw new Error(json.error ?? `HTTP ${response.status}`);
  return json;
}

export default function Knmi({ loc, setLoc }: PanelProps) {
  const nearest = useLoad<any>();
  const daily = useLoad<any>();
  const [layer, setLayer] = useState('');
  const [layerError, setLayerError] = useState('');
  const map = useRef<L.Map | null>(null);

  useEffect(() => {
    nearest.run(async () => {
      const result = await api(`/api/knmi/nearest?lat=${loc.lat}&lon=${loc.lon}`);
      daily.run(() => api(`/api/knmi/daily?station=${encodeURIComponent(result.station.id)}&from=${day(-31)}&to=${day(-1)}`));
      return result;
    });
  }, [loc.lat, loc.lon]);

  const station = nearest.data?.station;

  return (
    <section>
      <div className="row">
        <label>Kaartlaag <select value={layer} onChange={(e) => { setLayerError(''); setLayer(e.target.value); }}>
          <option value="">– geen –</option>
          {Object.entries(LAYERS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select></label>
        <span className="muted">Rasters over Nederland, nieuwste dag. Klik op de kaart voor een ander station.</span>
      </div>
      <MapView loc={loc} setLoc={setLoc} mapRef={map} deps={[station?.id, layer]} layers={(g) => {
        if (layer) {
          L.imageOverlay(`/api/knmi/wms?layer=${layer}`, NL, { opacity: 0.65, attribution: 'KNMI' })
            .on('error', () => setLayerError('Deze kaartlaag kon niet geladen worden.')).addTo(g);
        }
        if (station) L.circleMarker([station.lat, station.lon], { radius: 9, color: '#000', fillColor: '#ffcc00', fillOpacity: 1 })
          .bindTooltip(escapeHtml(`KNMI-station ${station.name}`), { permanent: true }).addTo(g);
      }} />
      {layer && !layerError && <img className="legendimg" src={`/api/knmi/wms/legend?layer=${layer}`} alt={`Legenda ${LAYERS[layer as keyof typeof LAYERS]}`} />}
      {layerError && <p className="error">{layerError}</p>}

      <Status busy={nearest.busy} error={nearest.error} />
      {nearest.data && (
        <>
          <h3>{station.name} <span className="muted">{station.km} km van het klikpunt{nearest.data.stale && ' · oudere waarden'}</span></h3>
          <Table head={['Grootheid', 'Waarde', 'Eenheid', 'Gemeten (UTC)', 'Kwaliteit']}
            rows={nearest.data.values.map((v: any) => [v.label, v.value, v.unit, v.observed_at.slice(0, 16).replace('T', ' '), `Tier ${v.confidence_tier}`])} />
        </>
      )}
      <Status busy={daily.busy} error={daily.error} />
      {daily.data?.series.map((s: any) => (
        <Chart key={s.parameter} title={`${s.label}, laatste 30 dagen`} unit={s.unit}
          series={[{ name: s.parameter, points: s.points.map(([t, v]: [string, number | null]) => [Date.parse(t), v] as [number, number | null]) }]} />
      ))}
      <p className="muted">Bron: <a href="https://dataplatform.knmi.nl/">KNMI Data Platform</a>. Stationsmetingen: Tier 2.</p>
    </section>
  );
}
