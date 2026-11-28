// Bostype uit de BGT: klik → de begroeide terreindelen in ±200 × 200 m rond het punt.
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { BGT_SOURCE, TYPES, boxAround, fetchBgt, type Vlak } from './bgtData';
import { drawVlakken } from './bgtLayer';
import { contains } from './geo';
import { MapView, Status, Table, useLoad, type PanelProps } from './shared';

export default function Bgt({ loc, setLoc }: PanelProps) {
  const map = useRef<L.Map | null>(null);
  const data = useLoad<{ vlakken: Vlak[]; more: boolean; lat: number; lon: number }>();

  // Hier gaat het om een klein stukje: meteen ver inzoomen.
  useEffect(() => { map.current!.setView([loc.lat, loc.lon], 17, { animate: false }); }, []);
  useEffect(() => {
    const { lat, lon } = loc;
    data.run(async () => ({ ...(await fetchBgt(boxAround(lat, lon), 100)), lat, lon }));
  }, [loc.lat, loc.lon]);

  const vlakken = data.data?.vlakken ?? [];
  const under = vlakken.find((v) => contains(v.polygons, data.data!.lat, data.data!.lon));

  return (
    <section>
      <p className="muted">Klik op de kaart: je ziet de begroeide terreindelen in een vlak van ±200 × 200 m.</p>
      <div className="legend">
        {Object.values(TYPES).map(([label, colour]) => <span key={label}><i style={{ background: colour }} />{label}</span>)}
      </div>
      <MapView loc={loc} setLoc={setLoc} mapRef={map} deps={[data.data]} layers={(g) => {
        if (!data.data) return;
        const b = boxAround(data.data.lat, data.data.lon);
        L.rectangle([[b.south, b.west], [b.north, b.east]], { color: '#000', weight: 1, dashArray: '4', fill: false, interactive: false }).addTo(g);
        drawVlakken(g, vlakken, { highlight: under });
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
      <p className="muted">Bron: {BGT_SOURCE} (CC0), actuele objecten.</p>
    </section>
  );
}
