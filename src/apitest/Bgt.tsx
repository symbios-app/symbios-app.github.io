// Bostype uit de BGT: een boskaart van het beeld; klik → de terreindelen in ±200 × 200 m rond het punt.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { focusArea } from './areas';
import { BGT_SOURCE, TYPES, boxAround, fetchBgt, type Vlak } from './bgtData';
import { BGT_DETAIL_ZOOM, BGT_MIN_ZOOM, bgtLayer } from './bgtLayer';
import { contains } from './geo';
import { MapView, Status, Table, useLoad, type PanelProps } from './shared';

const MAP_TYPES = (['loofbos', 'naaldbos', 'gemengd', 'heide'] as const).map((k) => TYPES[k]);

export default function Bgt({ loc, setLoc }: PanelProps) {
  const map = useRef<L.Map | null>(null);
  const [progress, setProgress] = useState('');
  const data = useLoad<{ vlakken: Vlak[]; more: boolean; lat: number; lon: number }>();

  // De boskaart staat op dit tabblad altijd aan.
  useEffect(() => {
    const m = map.current!;
    if (!focusArea()) m.setView([loc.lat, loc.lon], 14, { animate: false });
    const forest = bgtLayer(m, setProgress).addTo(m);
    return () => { forest.remove(); };
  }, []);
  useEffect(() => {
    const { lat, lon } = loc;
    data.run(async () => ({ ...(await fetchBgt(boxAround(lat, lon), 100)), lat, lon }));
  }, [loc.lat, loc.lon]);

  const vlakken = data.data?.vlakken ?? [];
  const under = vlakken.find((v) => contains(v.polygons, data.data!.lat, data.data!.lon));

  return (
    <section>
      <p className="muted">
        Boskaart (bos en heide) vanaf zoomniveau {BGT_MIN_ZOOM}. Tot niveau {BGT_DETAIL_ZOOM - 1} uit TOP10NL (snel, overzicht);
        vanaf niveau {BGT_DETAIL_ZOOM} uit de BGT (precies, maar de eerste keer traag). Klik op de kaart voor de
        BGT-terreindelen in ±200 × 200 m.
      </p>
      <div className="legend">
        {MAP_TYPES.map(([label, colour]) => <span key={label}><i style={{ background: colour }} />{label}</span>)}
      </div>
      <p><b>Kaart:</b> {progress}</p>
      <MapView forest loc={loc} setLoc={setLoc} mapRef={map} deps={[data.data]} layers={(g) => {
        if (!data.data) return;
        const b = boxAround(data.data.lat, data.data.lon);
        L.rectangle([[b.south, b.west], [b.north, b.east]], { color: '#000', weight: 1, dashArray: '4', fill: false, interactive: false }).addTo(g);
        // Alleen de omtrek van het aangeklikte object, zodat de boskaart zichtbaar blijft.
        if (under) {
          L.polygon(under.polygons.map((p) => p.map((r) => r.map(([lon, lat]): [number, number] => [lat, lon]))),
            { color: '#000', weight: 3, fill: false, interactive: false }).addTo(g);
        }
      }} />
      <Status busy={data.busy} error={data.error} />
      {data.data && (
        <>
          <p>
            Op het klikpunt: <b>{under ? `${TYPES[under.type][0]} (BGT: ${under.bgt})` : 'geen begroeid terreindeel'}</b>.
          </p>
          {vlakken.length > 0 ? (
            <Table head={['Bostype', 'BGT fysiek voorkomen', 'Plus-informatie', 'Oppervlakte (m²)']}
              rows={[...vlakken].sort((a, b) => b.m2 - a.m2)
                .map((v) => [TYPES[v.type][0] + (v === under ? ' ← klikpunt' : ''), v.bgt, v.plus, v.m2.toLocaleString('nl-NL')])} />
          ) : <p>Geen begroeide terreindelen in dit vlak.</p>}
          <p className="muted">
            Oppervlakte van het hele object, ook het deel buiten het vlak.
            {data.data.more && ' Er zijn meer dan 100 objecten; niet alles staat in de lijst.'}
          </p>
        </>
      )}
      <p className="muted">Bron: {BGT_SOURCE} en TOP10NL (Kadaster, CC BY 4.0).</p>
    </section>
  );
}
