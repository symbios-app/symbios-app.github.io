// Luchtmeetnet: meetstations op de kaart; klik → laatste PM2.5, PM10 en NO₂.
import { useState } from 'react';
import L from 'leaflet';
import { escapeHtml } from '../features/map/baseMap';
import stations from './data/luchtmeetnet-stations.json';
import { focusArea, inFocus } from './areas';
import { cached, fetchJson, takeSlot } from './cache';
import { AIR, parseMeasurements, type AirSeries, type Formula } from './sources';
import { Chart, MapView, Raw, Status, Table, useLoad, type PanelProps } from './shared';

type Station = (typeof stations.items)[number];
const API = 'https://api.luchtmeetnet.nl/open_api/measurements';
const url = (id: string) => `${API}?station_number=${id}&page=1&order_by=timestamp_measured&order_direction=desc`;
const time = (t: number) => new Date(t).toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' });

export default function Air({ loc, setLoc }: PanelProps) {
  const [station, setStation] = useState<Station | null>(null);
  const data = useLoad<{ series: AirSeries; fetchedAt: number; url: string }>();

  function open(s: Station) {
    setStation(s);
    data.run(async () => {
      const result = await cached(`rivm:${s.id}`, 15 * 60_000, async () => {
        takeSlot('rivm', 10);
        return parseMeasurements(await fetchJson(url(s.id)));
      });
      return { series: result.data, fetchedAt: result.fetchedAt, url: url(s.id) };
    });
  }

  const distance = (s: Station) => Math.hypot((s.lat - loc.lat) * 111, (s.lon - loc.lon) * 111 * Math.cos((loc.lat * Math.PI) / 180));
  const area = focusArea();
  const inside = stations.items.filter((s) => inFocus(s.lat, s.lon));
  // Geen station in je gebied: de dichtstbijzijnde erbuiten, duidelijk zo benoemd.
  const outside = !!area && inside.length === 0;
  const choice = area && !outside ? inside : stations.items;
  const nearest = [...choice].sort((a, b) => distance(a) - distance(b)).slice(0, outside ? 3 : 8);
  const formulas = Object.keys(AIR) as Formula[];

  return (
    <section>
      <p className="muted">{stations.items.length} meetstations (lijst van {stations.opgehaald}). Klik op een station.</p>
      {area && <p><b>{inside.length}</b> station(s) in {area.name}.{outside && ' Hieronder de dichtstbijzijnde daarbuiten.'}</p>}
      <div className="row">
        <span>Dichtstbij:</span>
        {nearest.map((s) => (
          <button key={s.id} className={s.id === station?.id ? 'on' : ''} onClick={() => open(s)}>
            {s.name} ({distance(s).toFixed(0)} km)
          </button>
        ))}
      </div>
      <MapView loc={loc} setLoc={setLoc} deps={[station?.id]} layers={(g) => {
        choice.forEach((s) => L.circleMarker([s.lat, s.lon], {
          radius: s.id === station?.id ? 10 : 7, color: '#222', weight: 1, fillOpacity: 0.9, bubblingMouseEvents: false,
          fillColor: s.id === station?.id ? '#e8702a' : '#2a78d6',
        }).bindTooltip(escapeHtml(`${s.name} (${s.id})`)).on('click', () => open(s)).addTo(g));
      }} />
      {station && (
        <div className="box">
          <h3>{station.name} <span className="muted">{station.id} · {station.type} · {station.organisation}</span></h3>
          <Status busy={data.busy} error={data.error} />
          {data.data && (
            <>
              <Table head={['Stof', 'Laatste waarde', 'Gemeten op']} rows={formulas.map((f) => {
                const last = data.data!.series[f].at(-1);
                return [AIR[f], last ? `${last[1]} µg/m³` : 'niet gemeten', last ? time(last[0]) : '–'];
              })} />
              {formulas.filter((f) => data.data!.series[f].length > 1).map((f) => (
                <Chart key={f} title={`${AIR[f]}, afgelopen dagen`} unit="µg/m³" series={[{ name: AIR[f], points: data.data!.series[f] }]} />
              ))}
              <p className="muted">Opgehaald {time(data.data.fetchedAt)} (15 min bewaard). Uurwaarden, ongevalideerd.</p>
              <Raw url={data.data.url} data={data.data.series} />
            </>
          )}
        </div>
      )}
      <p className="muted">Bron: <a href="https://www.luchtmeetnet.nl/">Luchtmeetnet.nl</a> (RIVM en partners). Limiet: 100 verzoeken per 5 minuten; hier hooguit 10 per minuut.</p>
    </section>
  );
}
