// BRO-peilbuizen als kaartpunten (PDOK OGC API). Klik → meetreeks op de BRO-tab.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { focusArea, focusBounds, inFocus } from './areas';
import { cached, fetchJson, takeSlot } from './cache';
import { parseWellFeatures, type Well } from './sources';
import { MapView, Status, useLoad, type PanelProps } from './shared';

const API = 'https://api.pdok.nl/bzk/bro-gminsamenhang-karakteristieken/ogc/v1/collections/gm_gmw/items';
const MIN_ZOOM = 11;
const MAX = 1000;

export default function Wells({ loc, setLoc, openWell }: PanelProps) {
  const map = useRef<L.Map | null>(null);
  const [selected, setSelected] = useState<Well | null>(null);
  const [zoomedOut, setZoomedOut] = useState(false);
  const wells = useLoad<{ wells: Well[]; fetchedAt: number }>();

  function load() {
    const m = map.current!;
    const tooFar = !focusArea() && m.getZoom() < MIN_ZOOM;
    setZoomedOut(tooFar);
    if (tooFar) return;
    const b = focusBounds() ?? m.getBounds();
    // Op 0,01 graad afgerond, zodat een klein stukje schuiven de cache raakt.
    const bbox = [Math.floor(b.getWest() * 100), Math.floor(b.getSouth() * 100), Math.ceil(b.getEast() * 100), Math.ceil(b.getNorth() * 100)]
      .map((n) => (n / 100).toFixed(2)).join(',');
    wells.run(async () => {
      const result = await cached(`gmw:${bbox}`, 24 * 3_600_000, async () => {
        takeSlot('pdok-gmw', 15);
        return parseWellFeatures(await fetchJson(`${API}?f=json&limit=${MAX}&bbox=${bbox}`));
      });
      return { wells: result.data.filter((w) => inFocus(w.lat, w.lon)), fetchedAt: result.fetchedAt };
    });
  }
  useEffect(() => {
    const timer = setTimeout(load, 300); // wacht tot de kaart op zijn plek staat
    return () => clearTimeout(timer);
  }, [loc.view]);

  const list = wells.data?.wells ?? [];
  const field = (w: Well, name: string) => w.fields.find(([k]) => k === name)?.[1];

  return (
    <section>
      <div className="row">
        <button className="go" onClick={load} disabled={wells.busy}>Peilbuizen in dit beeld</button>
        {wells.data && <span className="muted">{list.length} putten{list.length >= MAX && ' (maximum; zoom in voor alles)'}, opgehaald {new Date(wells.data.fetchedAt).toLocaleDateString('nl-NL')}.</span>}
      </div>
      {zoomedOut && <p className="error">Zoom verder in (niveau {MIN_ZOOM} of hoger) en klik opnieuw.</p>}
      <Status busy={wells.busy} error={wells.error} />
      {selected && (
        <div className="box">
          <h3>{selected.id}</h3>
          <p>
            Maaiveld {selected.ground ?? 'onbekend'} m NAP · {selected.tubes} buis/buizen · geregistreerd{' '}
            {field(selected, 'object_registration_time')?.slice(0, 10) ?? 'onbekend'}
          </p>
          <button className="go" onClick={() => openWell!(selected)}>Meetreeks bekijken (BRO-tab)</button>
        </div>
      )}
      <MapView loc={loc} setLoc={setLoc} mapRef={map} deps={[wells.data, selected?.id]} layers={(g) => {
        const renderer = L.canvas({ padding: 0.5 });
        list.forEach((w) => L.circleMarker([w.lat, w.lon], {
          renderer, radius: w.id === selected?.id ? 9 : 5, color: '#222', weight: 1, fillOpacity: 0.9, bubblingMouseEvents: false,
          fillColor: w.id === selected?.id ? '#e8702a' : '#2a78d6',
        }).bindTooltip(w.id).on('click', () => setSelected(w)).addTo(g));
      }} />
      <p className="muted">Bron: BRO grondwatermonitoring in samenhang (PDOK, CC0).</p>
    </section>
  );
}
