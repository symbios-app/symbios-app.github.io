import { useState } from 'react';
import L from 'leaflet';
import { Chart, MapView, Raw, Status, Table, getJson, getText, useLoad, type PanelProps, type Series } from './shared';

const API = 'https://publiek.broservices.nl/gm';
type Well = { id: string; lat: number; lon: number; ground: number | null; tubes: string; fields: [string, string][] };

const xml = (text: string) => new DOMParser().parseFromString(text, 'application/xml');
/** Alle bladelementen als [naam, waarde]; genoeg om elk BRO-XML-object leesbaar te tonen. */
const leaves = (el: Element): [string, string][] =>
  [...el.getElementsByTagName('*')]
    .filter((e) => !e.children.length && e.textContent!.trim())
    .map((e) => [e.localName, e.textContent!.trim()]);

function parseWells(text: string): Well[] {
  return [...xml(text).getElementsByTagNameNS('*', 'GMW_C')].map((el) => {
    const first = (name: string) => el.getElementsByTagNameNS('*', name)[0];
    const pos = first('standardizedLocation')?.getElementsByTagNameNS('*', 'pos')[0]?.textContent!.trim().split(/\s+/);
    const ground = first('groundLevelPosition')?.textContent;
    return {
      id: first('broId').textContent!, lat: +(pos?.[0] ?? NaN), lon: +(pos?.[1] ?? NaN),
      ground: ground ? +ground : null, tubes: first('numberOfMonitoringTubes')?.textContent ?? '?', fields: leaves(el),
    };
  }).filter((w) => Number.isFinite(w.lat) && Number.isFinite(w.lon));
}

export default function Bro({ loc, setLoc }: PanelProps) {
  const [radius, setRadius] = useState(3);
  const search = useLoad<{ wells: Well[]; raw: string }>();
  const well = useLoad<{ well: Well; relations: any; url: string }>();
  const wells = search.data?.wells ?? [];

  function find() {
    const body = JSON.stringify({ area: { enclosingCircle: { center: { lat: loc.lat, lon: loc.lon }, radius } } });
    search.run(async () => {
      const raw = await getText(`${API}/gmw/v1/characteristics/searches`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
      });
      return { raw, wells: parseWells(raw) };
    });
  }
  function open(w: Well) {
    const url = `${API}/v1/gmw-relations/${w.id}`;
    well.run(async () => ({ well: w, url, relations: await getJson(url) }));
  }

  return (
    <section>
      <div className="row">
        <label>Straal (km) <input type="number" min="0.5" max="20" step="0.5" value={radius} onChange={(e) => setRadius(+e.target.value)} /></label>
        <button className="go" onClick={find} disabled={search.busy}>Zoek peilbuizen (GMW)</button>
        <span className="muted">Blauw = peilbuis; klik erop op de kaart of kies hem onder de tabel.</span>
      </div>
      <MapView loc={loc} setLoc={setLoc} deps={[search.data, well.data?.well.id]} layers={(g) => {
        wells.forEach((w) => L.circleMarker([w.lat, w.lon], {
          radius: 6, bubblingMouseEvents: false,
          color: w.id === well.data?.well.id ? '#e8702a' : '#2a78d6', fillOpacity: 0.7,
        }).bindTooltip(w.id).on('click', () => open(w)).addTo(g));
      }} />
      <Status busy={search.busy} error={search.error} />
      <Status busy={well.busy} error={well.error} />
      {well.data && <WellDetail key={well.data.well.id} {...well.data} />}
      {search.data && (
        <>
          <p>{wells.length} peilbuisput(ten) gevonden.</p>
          <Table head={['BRO-ID', 'Maaiveld (m NAP)', 'Aantal buizen', 'Afstand (km)']}
            rows={wells.map((w) => [w.id, w.ground, w.tubes,
              Math.hypot((w.lat - loc.lat) * 111, (w.lon - loc.lon) * 111 * Math.cos((loc.lat * Math.PI) / 180)).toFixed(2)])
              .sort((a, b) => Number(a[3]) - Number(b[3]))} />
          <label>Open put <select value={well.data?.well.id ?? ''} onChange={(e) => open(wells.find((w) => w.id === e.target.value)!)}>
            <option value="" disabled>kies…</option>
            {wells.map((w) => <option key={w.id}>{w.id}</option>)}
          </select></label>
          <Raw data={search.data.raw} />
        </>
      )}
      <p className="muted">Grondwaterdata: Basisregistratie Ondergrond (BRO), publiek.broservices.nl.</p>
    </section>
  );
}

function WellDetail({ well, relations, url }: { well: Well; relations: any; url: string }) {
  const series = useLoad<{ id: string; csv: string; summary: unknown }>();
  const object = useLoad<{ url: string; text: string }>();
  const [belowGround, setBelowGround] = useState(true);
  const tubes: any[] = relations.monitoringTubeReferences ?? [];

  const openSeries = (id: string) => series.run(async () => ({
    id,
    csv: await getText(`${API}/gld/v1/seriesAsCsv/${id}`),
    summary: await getJson(`${API}/gld/v1/objects/${id}/observationsSummary`),
  }));
  const openObject = (url: string) => object.run(async () => ({ url, text: await getText(url) }));

  return (
    <div className="box">
      <h3>{well.id}</h3>
      <button onClick={() => openObject(`${API}/gmw/v1/objects/${well.id}`)}>Volledig putobject</button>
      <details><summary>Putkenmerken</summary><Table head={['Veld', 'Waarde']} rows={well.fields} /></details>
      {tubes.map((t) => (
        <div className="row" key={t.tubeNumber}>
          <b>Buis {t.tubeNumber}</b> <span className="muted">bovenkant filter {t.screenTopPosition} m NAP</span>
          {t.gldReferences.map((r: any) => (
            <button className="go" key={r.broId} onClick={() => openSeries(r.broId)}>Grondwaterstanden {r.broId}</button>
          ))}
          {[...t.garReferences, ...t.gmnReferences, ...t.frdReferences].map((r: any) => (
            <button key={r.broId} onClick={() => openObject(r.url)}>
              {{ GAR: 'Waterkwaliteit', GMN: 'Meetnet', FRD: 'Formatieweerstand' }[r.broId.slice(0, 3) as 'GAR'] ?? 'Object'} {r.broId}
            </button>
          ))}
          {!t.gldReferences.length && <span className="muted">geen standreeks</span>}
        </div>
      ))}

      <Status busy={series.busy} error={series.error} />
      {series.data && (
        <>
          <label>
            <input type="checkbox" checked={belowGround} disabled={well.ground == null} onChange={() => setBelowGround(!belowGround)} />
            Toon als meters onder maaiveld (m -mv) in plaats van m NAP
          </label>
          <Levels csv={series.data.csv} id={series.data.id} ground={belowGround ? well.ground : null} />
          <details><summary>Overzicht van observaties</summary><pre>{JSON.stringify(series.data.summary, null, 2)}</pre></details>
          <Raw url={`${API}/gld/v1/seriesAsCsv/${series.data.id}`} data={series.data.csv} />
        </>
      )}

      <Status busy={object.busy} error={object.error} />
      {object.data && (
        <>
          <h4>{object.data.url.split('/').pop()}</h4>
          <div className="tall">
            <Table head={['Veld', 'Waarde']} rows={leaves(xml(object.data.text).documentElement).slice(0, 500)} />
          </div>
          <Raw url={object.data.url} data={object.data.text} />
        </>
      )}
      <Raw url={url} data={relations} />
    </div>
  );
}

function Levels({ csv, id, ground }: { csv: string; id: string; ground: number | null }) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const names = head.split(',');
  // Waardekolommen heten "… Waarde [m]" (voorlopig, beoordeeld, controle, onbekend), t.o.v. NAP.
  const series: Series[] = names.flatMap((name, col) => {
    if (!name.includes('Waarde')) return [];
    const points = lines.map((line) => line.split(','))
      .filter((c) => c[col] !== '' && c[col] != null && Number.isFinite(+c[col]))
      .map((c) => [+c[0], +(ground == null ? +c[col] : ground - +c[col]).toFixed(3)] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    return points.length ? [{ name: name.replace(' [m]', ''), points }] : [];
  });
  // Bij lange reeksen uitdunnen zodat de grafiek vlot blijft.
  const total = series.reduce((n, s) => n + s.points.length, 0);
  const thinned = series.map((s) => ({ ...s, points: s.points.filter((_, i) => i % Math.ceil(s.points.length / 3000) === 0) }));
  return (
    <>
      <Chart title={`Grondwaterstand ${id}`} unit={ground == null ? 'm NAP' : 'm onder maaiveld, hoger = dieper'} series={thinned} />
      <p className="muted">{total} metingen.</p>
    </>
  );
}
