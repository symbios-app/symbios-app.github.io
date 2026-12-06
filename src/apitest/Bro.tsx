import { useEffect, useState } from 'react';
import L from 'leaflet';
import { escapeHtml } from '../features/map/baseMap';
import { Chart, HeatLegend, MapView, Raw, Status, Table, getJson, getText, useLoad, type PanelProps, type Series } from './shared';
import { focusArea, inFocus } from './areas';
import { YEAR } from './groundwater';
import { waterSurface } from './waterSurface';
import { PALETTES, css } from './palette';
import ScaleControls, { useSettings } from './ScaleControls';
import { autoRange, buildScale } from './scale';
import type { Well } from './sources';

export const API = 'https://publiek.broservices.nl/gm';

/** Waardekolommen uit de BRO-CSV ("… Waarde [m]", t.o.v. NAP), gesorteerd op tijd. */
function parseCsv(csv: string) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const rows = lines.map((line) => line.split(','));
  return head.split(',').flatMap((name, col) => {
    if (!name.includes('Waarde')) return [];
    const points = rows.filter((c) => c[col] !== '' && c[col] != null && Number.isFinite(+c[col]))
      .map((c) => [+c[0], +c[col]] as [number, number]).sort((a, b) => a[0] - b[0]);
    return points.length ? [{ name: name.replace(' [m]', ''), points }] : [];
  });
}

type Value = { v: number; note: string; t?: number };
const COLOR_BY = {
  latest: { label: 'Laatste grondwaterstand (m onder maaiveld)', unit: 'm', palette: PALETTES.depth },
  ground: { label: 'Maaiveldhoogte (m NAP)', unit: 'm', palette: PALETTES.elevation },
  screen: { label: 'Bovenkant ondiepste filter (m NAP)', unit: 'm', palette: PALETTES.elevation },
  tubes: { label: 'Aantal peilbuizen', unit: '', palette: PALETTES.neutral },
};
const distance = (w: Well, l: { lat: number; lon: number }) =>
  Math.hypot((w.lat - l.lat) * 111, (w.lon - l.lon) * 111 * Math.cos((l.lat * Math.PI) / 180));
const MAX_LATEST = 25;

/** De BRO-server weigert snelle reeksen aanvragen (429): even wachten en opnieuw proberen. */
async function patient<T>(request: () => Promise<T>): Promise<T> {
  for (const wait of [1500, 4000]) {
    try { return await request(); } catch (e) {
      if (!(e as Error).message.startsWith('HTTP 429')) throw e;
      await new Promise((done) => setTimeout(done, wait));
    }
  }
  return request();
}

/** Laatste meting van de eerste standreeks van een put, omgerekend naar m onder maaiveld. */
export async function latestLevel(w: Well): Promise<(Value & { t: number }) | null> {
  if (w.ground == null) return null;
  const relations = await patient(() => getJson(`${API}/v1/gmw-relations/${w.id}`));
  const gld = relations.monitoringTubeReferences?.flatMap((t: any) => t.gldReferences)[0];
  if (!gld) return null;
  const last = parseCsv(await patient(() => getText(`${API}/gld/v1/seriesAsCsv/${gld.broId}`)))
    .map((s) => s.points[s.points.length - 1]).sort((a, b) => b[0] - a[0])[0];
  return last ? { v: +(w.ground - last[1]).toFixed(2), note: new Date(last[0]).toLocaleDateString('nl-NL'), t: last[0] } : null;
}

const xml = (text: string) => new DOMParser().parseFromString(text, 'application/xml');
/** Alle bladelementen als [naam, waarde]; genoeg om elk BRO-XML-object leesbaar te tonen. */
const leaves = (el: Element): [string, string][] =>
  [...el.getElementsByTagName('*')]
    .filter((e) => !e.children.length && e.textContent!.trim())
    .map((e) => [e.localName, e.textContent!.trim()]);

export function parseWells(text: string): Well[] {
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

/** Zoekvlak voor de BRO: je gebied, of een cirkel rond het punt. */
export function searchArea(centre: { lat: number; lon: number }, radius: number) {
  const area = focusArea();
  if (!area) return { enclosingCircle: { center: { lat: centre.lat, lon: centre.lon }, radius } };
  const [[s, w], [n, e]] = area.bbox;
  return { boundingBox: { lowerCorner: { lat: s, lon: w }, upperCorner: { lat: n, lon: e } } };
}

export default function Bro({ loc, setLoc, initialWell }: PanelProps & { initialWell?: Well | null }) {
  const [radius, setRadius] = useState(3);
  const search = useLoad<{ wells: Well[]; raw: string }>();
  const well = useLoad<{ well: Well; relations: any; url: string }>();
  const wells = search.data?.wells ?? [];
  const [colorBy, setColorBy] = useState<keyof typeof COLOR_BY>('latest');
  const levels = useLoad<Map<string, Value>>();

  useEffect(() => { find(); }, []);
  useEffect(() => { if (initialWell) open(initialWell); }, [initialWell?.id]);
  useEffect(() => {
    if (colorBy !== 'latest' || !wells.length) return;
    const queue = [...wells].sort((a, b) => distance(a, loc) - distance(b, loc)).slice(0, MAX_LATEST);
    levels.run(async () => {
      const found = new Map<string, Value>();
      // Vier tegelijk, om de BRO-server niet te overspoelen.
      await Promise.all([0, 1, 2, 3].map(async () => {
        for (let w = queue.shift(); w; w = queue.shift()) {
          const value = await latestLevel(w).catch(() => null);
          if (value) found.set(w.id, value);
        }
      }));
      return found;
    });
  }, [search.data, colorBy]);

  const valueOf = (w: Well): Value | null => {
    if (colorBy === 'latest') return levels.data?.get(w.id) ?? null;
    const raw = colorBy === 'ground' ? w.ground : colorBy === 'tubes' ? w.tubes
      : w.fields.find(([k]) => k === 'shallowestScreenTopPosition')?.[1];
    return raw != null && Number.isFinite(+raw) ? { v: +raw, note: '' } : null;
  };
  const values = wells.flatMap((w) => valueOf(w)?.v ?? []);
  const info = COLOR_BY[colorBy];
  const [settings, save] = useSettings(`bro:${colorBy}`);
  const sc = buildScale(settings, info.palette, Math.min(...values), Math.max(...values));

  function find() {
    const body = JSON.stringify({ area: searchArea(loc, radius) });
    search.run(async () => {
      const raw = await getText(`${API}/gmw/v1/characteristics/searches`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
      });
      return { raw, wells: parseWells(raw).filter((w) => inFocus(w.lat, w.lon)) };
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
        <label>Kleur op kaart <select value={colorBy} onChange={(e) => setColorBy(e.target.value as keyof typeof COLOR_BY)}>
          {Object.entries(COLOR_BY).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
        </select></label>
        <span className="muted">Klik op een put voor de historie. Grijs = geen waarde.</span>
      </div>
      {values.length > 0 && (
        <>
          <ScaleControls settings={settings} save={save} opacity={0.9} onAuto={() => save({ ...settings, mode: 'spread',
            ...autoRange((settings.palette && PALETTES[settings.palette]) || info.palette, sc.min, sc.max, settings.minSpan) })} />
          <HeatLegend label={info.label} unit={info.unit} sc={sc}
            low={colorBy === 'latest' ? '(ondiep, nat)' : ''} high={colorBy === 'latest' ? '(diep, droog)' : ''} />
        </>
      )}
      {colorBy === 'latest' && <>
        <Status busy={levels.busy} error={levels.error} />
        <p className="muted">Standen voor de {MAX_LATEST} dichtstbijzijnde putten. De meetdatum verschilt per put (zie tooltip).</p>
      </>}
      <MapView loc={loc} setLoc={setLoc} deps={[search.data, well.data?.well.id, levels.data, colorBy, JSON.stringify(settings)]} layers={(g) => {
        if (colorBy === 'latest') {
          // Vlak tussen de putten, alleen met metingen van de afgelopen 2 jaar.
          const recent = wells.flatMap((w) => {
            const last = levels.data?.get(w.id);
            return last?.t && Date.now() - last.t < 2 * YEAR ? [{ id: w.id, lat: w.lat, lon: w.lon, v: last.v, t: last.t }] : [];
          });
          waterSurface(recent, 750, buildScale({ mode: 'fixed' }, PALETTES.depth, 0, 4).color, 0.75)?.addTo(g);
        }
        wells.forEach((w) => {
          const value = valueOf(w);
          const active = w.id === well.data?.well.id;
          L.circleMarker([w.lat, w.lon], {
            radius: active ? 10 : 5, bubblingMouseEvents: false, weight: active ? 3 : 1,
            color: '#222', fillColor: value ? css(sc.color(value.v)) : '#999', fillOpacity: settings.opacity ?? 0.9,
          }).bindTooltip(escapeHtml(value ? `${w.id}: ${value.v} ${info.unit} ${value.note}` : w.id)).on('click', () => open(w)).addTo(g);
        });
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
  // Historie meteen tonen als de put een standreeks heeft.
  useEffect(() => {
    const first = tubes.flatMap((t) => t.gldReferences)[0];
    if (first) openSeries(first.broId);
  }, []);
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
  const series: Series[] = parseCsv(csv).map((x) => ({
    name: x.name, points: x.points.map(([t, v]) => [t, +(ground == null ? v : ground - v).toFixed(3)] as [number, number]),
  }));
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
