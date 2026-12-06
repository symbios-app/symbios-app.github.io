// BRO-peilbuizen als grondwaterkaart (m onder maaiveld), met de putten zelf als optie.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { escapeHtml } from '../features/map/baseMap';
import AreaStats from './AreaStats';
import { focusArea, focusBounds, inFocus } from './areas';
import { candidates, estimate, farthest, loadLevels, type Level } from './groundwater';
import { PALETTES, css } from './palette';
import ScaleControls, { useSettings } from './ScaleControls';
import { autoRange, buildScale } from './scale';
import type { Well } from './sources';
import { PERIODS, measuredWithin, type Candidate } from './wellSeries';
import { HeatLegend, MapView, Status, useLoad, type PanelProps } from './shared';
import { waterSurface } from './waterSurface';

const MIN_ZOOM = 11;
const BATCH = 90; // putten per keer opvragen (BRO weigert snelle reeksen)
// Vaste kleuren: een diepte heeft altijd dezelfde, natuurlijke kleur.
const REALISTIC = { mode: 'fixed' as const, lo: 0, hi: 4 };
const date = (t: number) => new Date(t).toLocaleDateString('nl-NL');

export default function Wells({ loc, setLoc, openWell }: PanelProps) {
  const map = useRef<L.Map | null>(null);
  const [selected, setSelected] = useState<Well | null>(null);
  const [zoomedOut, setZoomedOut] = useState(false);
  const [dots, setDots] = useState(false);
  const [days, setDays] = useState(730);
  const [radius, setRadius] = useState(1000);
  const [limit, setLimit] = useState(BATCH);
  const [levels, setLevels] = useState<Level[]>([]);
  const [done, setDone] = useState(0);
  const wells = useLoad<{ found: Candidate[]; total: number; complete: boolean }>();
  const [settings, save] = useSettings('peil:kaart', REALISTIC);

  function load() {
    const m = map.current!;
    const tooFar = !focusArea() && m.getZoom() < MIN_ZOOM;
    setZoomedOut(tooFar);
    if (tooFar) return;
    const b = focusBounds() ?? m.getBounds();
    // Op 0,01 graad afgerond, zodat een klein stukje schuiven de cache raakt.
    const bbox = [Math.floor(b.getWest() * 100), Math.floor(b.getSouth() * 100), Math.ceil(b.getEast() * 100), Math.ceil(b.getNorth() * 100)]
      .map((n) => (n / 100).toFixed(2)).join(',');
    setSelected(null);
    setLimit(BATCH);
    wells.run(async () => {
      const result = await candidates(bbox);
      return { ...result, found: result.found.filter((c) => inFocus(c.lat, c.lon)) };
    });
  }
  // Genoeg ingezoomd dat de metingen een aaneengesloten beeld geven (met een gebied: dat gebied).
  useEffect(() => {
    if (!focusArea()) map.current!.setView([loc.lat, loc.lon], 13, { animate: false });
  }, []);
  useEffect(() => {
    const timer = setTimeout(load, 300); // wacht tot de kaart op zijn plek staat
    return () => clearTimeout(timer);
  }, [loc.view]);

  // Alleen putten met een meting in de gekozen periode, en daarvan de verst uit elkaar liggende.
  const list = (wells.data?.found ?? []).filter((c) => measuredWithin(c, days));
  const sample = farthest(list, limit);
  const todo = sample.length;

  useEffect(() => {
    let stop = false;
    setLevels([]);
    setDone(0);
    if (!sample.length) return;
    const timer = setTimeout(() => loadLevels(sample, (found, n) => { setLevels(found); setDone(n); }, () => stop), 200);
    return () => { stop = true; clearTimeout(timer); };
  }, [wells.data, days, limit]);

  const used = levels;
  const values = used.map((l) => l.v);
  const sc = buildScale(settings, PALETTES.depth, Math.min(...values), Math.max(...values));
  const dates = used.map((l) => l.t).sort((a, b) => a - b);
  const round = (n: number) => +n.toFixed(2);

  const clicked = estimate(used, loc.lat, loc.lon, radius);
  const nearest = [...used].sort((a, b) => Math.hypot(a.lat - loc.lat, (a.lon - loc.lon) * 0.62) - Math.hypot(b.lat - loc.lat, (b.lon - loc.lon) * 0.62))[0];
  const shown = selected ?? (clicked ? list.find((w) => w.id === nearest?.id) ?? null : null);
  const shownLevel = levels.find((l) => l.id === shown?.id);
  const field = (w: Well, name: string) => w.fields.find(([k]) => k === name)?.[1];

  return (
    <section>
      <div className="row">
        <button className="go" onClick={load} disabled={wells.busy}>Grondwaterkaart van dit beeld</button>
        <label>Bereik per put <select value={radius} onChange={(e) => setRadius(+e.target.value)}>
          {[250, 500, 750, 1000, 2000].map((r) => <option key={r} value={r}>{r} m</option>)}
        </select></label>
        <label>Gemeten in <select value={days} onChange={(e) => { setLimit(BATCH); setSelected(null); setDays(+e.target.value); }}>
          {PERIODS.map(([label, d]) => <option key={d} value={d}>{label}</option>)}
        </select></label>
        <label><input type="checkbox" checked={dots} onChange={() => setDots(!dots)} />Putten tonen</label>
        {list.length > todo && done >= todo && <button onClick={() => setLimit(limit + BATCH)}>Meer putten opvragen</button>}
      </div>
      {wells.data && (
        <p className="muted">
          {wells.data.total} putten{!wells.data.complete && ' (maximum; zoom in voor alles)'} · met een meting in deze periode: {list.length}.
          Standen opgevraagd: {done} van {todo}{done < todo && ' (bezig…)'} · in de kaart: {used.length}
          {dates.length > 0 && ` (metingen van ${date(dates[0])} tot ${date(dates.at(-1)!)})`}.
        </p>
      )}
      {zoomedOut && <p className="error">Zoom verder in (niveau {MIN_ZOOM} of hoger) en klik opnieuw.</p>}
      <Status busy={wells.busy} error={wells.error} />
      {wells.data && !list.length && <p>Geen putten met een meting in deze periode. Kies een langere periode of zoom uit.</p>}
      <ScaleControls settings={settings} save={save} opacity={0.8} defaults={REALISTIC} onAuto={() => values.length && save({
        ...settings, mode: 'spread', ...autoRange(PALETTES.depth, Math.min(...values), Math.max(...values)) })} />
      <HeatLegend label="Grondwater onder maaiveld" unit="m" sc={sc} measured={values.length > 0} low="(nat)" high="(droog)" />
      {focusArea() && values.length > 0 && (
        <AreaStats mean={round(values.reduce((a, b) => a + b, 0) / values.length)} min={round(Math.min(...values))} max={round(Math.max(...values))} unit="m onder maaiveld" />
      )}
      <MapView loc={loc} setLoc={(l) => { setSelected(null); setLoc(l); }} mapRef={map}
        deps={[levels, days, radius, dots, shown?.id, JSON.stringify(settings)]} layers={(g) => {
          waterSurface(used, radius, sc.color, settings.opacity ?? 0.8)?.addTo(g);
          if (!dots) return;
          const renderer = L.canvas({ padding: 0.5 });
          list.forEach((w) => {
            const level = used.find((l) => l.id === w.id);
            L.circleMarker([w.lat, w.lon], {
              renderer, radius: level ? 5 : 3, color: '#222', weight: 1, bubblingMouseEvents: false,
              fillColor: level ? css(sc.color(level.v)) : '#999', fillOpacity: 1,
            }).bindTooltip(escapeHtml(level ? `${w.id}: ${level.v} m (${date(level.t)})` : w.id)).on('click', () => setSelected(w)).addTo(g);
          });
        }} />
      <p>
        Op het klikpunt: {clicked ? <b>ongeveer {clicked.value.toFixed(2)} m onder maaiveld</b> : 'geen meting binnen bereik'}.
      </p>
      {shown && (
        <div className="box">
          <h3>{shown.id} <span className="muted">{selected ? 'gekozen put' : 'dichtstbijzijnde put met meting'}</span></h3>
          <p>
            {shownLevel ? <>Laatste stand <b>{shownLevel.v} m onder maaiveld</b> op {date(shownLevel.t)} · </> : 'Stand niet opgevraagd · '}
            maaiveld {shown.ground ?? 'onbekend'} m NAP · {shown.tubes} buis/buizen · geregistreerd{' '}
            {field(shown, 'object_registration_time')?.slice(0, 10) ?? 'onbekend'}
          </p>
          <button className="go" onClick={() => openWell!(shown)}>Meetreeks bekijken (BRO-tab)</button>
        </div>
      )}
      <p className="muted">
        Bron: BRO (PDOK en publiek.broservices.nl, CC0). Dit is een <b>schatting</b> tussen losse putten, geen gemeten kaart:
        sloten, hoogteverschillen en bodemlagen zijn niet meegenomen, en de meetdatum verschilt per put. Per put telt de eerste
        peilbuis met een meetreeks.
      </p>
    </section>
  );
}
