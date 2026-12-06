import { useEffect, useState } from 'react';
import { followNatura } from './AreaBar';
import { focusArea, inFocus } from './areas';
import { contains } from './geo';
import L from 'leaflet';
import { escapeHtml } from '../features/map/baseMap';
import { HeatLegend, MapView, Raw, Status, Table, getJson, useLoad, type PanelProps } from './shared';
import { PALETTES, css } from './palette';
import ScaleControls, { useSettings } from './ScaleControls';
import { autoRange, buildScale } from './scale';

const API = 'https://api.pdok.nl/rvo/natura2000/ogc/v1/collections/natura2000';
const WMS = 'https://service.pdok.nl/rvo/natura2000/wms/v1_0';
const TYPES: Record<string, [string, string]> = {
  HR: ['Habitatrichtlijn', '#e8a200'],
  VR: ['Vogelrichtlijn', '#2a78d6'],
  'VR+HR': ['Vogel- en Habitatrichtlijn', '#1a9e77'],
};
const color = (t: string) => TYPES[t]?.[1] ?? '#a24fbf';

export default function Natura({ loc, setLoc }: PanelProps) {
  const [name, setName] = useState('Kampina & Oisterwijkse Vennen');
  const [radius, setRadius] = useState(10);
  const [wms, setWms] = useState(false);
  const { data, error, busy, run } = useLoad<{ url: string; json: any }>();
  const meta = useLoad<unknown>();
  const [colorBy, setColorBy] = useState<'area' | 'type'>('area');
  const [picked, setPicked] = useState<any>(null);
  useEffect(() => { around(radius); }, []);

  const fetchItems = (params: Record<string, string>) => {
    const url = `${API}/items?${new URLSearchParams({ f: 'json', limit: '100', ...params })}`;
    run(async () => {
      const json = await getJson(url);
      const area = focusArea();
      // Alleen gebieden die je gebied raken: een randpunt van het een ligt in het ander.
      if (area) {
        json.features = json.features.filter((f: any) => {
          const polygons = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates];
          return polygons.some((p: any) => p[0].some(([lon, lat]: [number, number]) => inFocus(lat, lon)))
            || area.polygons.some(([outer]) => outer.some(([lon, lat]) => contains(polygons, lat, lon)));
        });
      }
      return { url, json };
    });
  };
  const around = (km: number) => {
    const area = focusArea();
    if (area) {
      const [[s, w], [n, e]] = area.bbox;
      return fetchItems({ bbox: [w, s, e, n].map((v) => v.toFixed(5)).join(',') });
    }
    const dLat = km / 111;
    const dLon = km / (111 * Math.cos((loc.lat * Math.PI) / 180));
    fetchItems({ bbox: [loc.lon - dLon, loc.lat - dLat, loc.lon + dLon, loc.lat + dLat].map((n) => n.toFixed(5)).join(',') });
  };
  const features: any[] = data?.json.features ?? [];
  const areas = features.map((f) => f.properties.shape_area / 1e4);
  const [settings, save] = useSettings('natura:oppervlak');
  const sc = buildScale(settings, PALETTES.area, Math.min(...areas), Math.max(...areas));
  const fill = (p: any) => (colorBy === 'type' ? color(p.beschermin) : css(sc.color(p.shape_area / 1e4)));

  return (
    <section>
      <div className="row">
        <label>Straal (km) <input type="number" min="1" max="200" value={radius} onChange={(e) => setRadius(+e.target.value)} /></label>
        <button className="go" onClick={() => around(radius)} disabled={busy}>Gebieden rond locatie</button>
        <input size={32} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="go" onClick={() => fetchItems({ naam_n2k: name })} disabled={busy}>Zoek op exacte naam</button>
        <label><input type="checkbox" checked={wms} onChange={() => setWms(!wms)} />WMS-laag (heel Nederland)</label>
        <button onClick={() => meta.run(async () => ({
          collectie: await getJson(`${API}?f=json`), filters: await getJson(`${API}/queryables?f=json`),
        }))}>Metadata</button>
      </div>
      <label>Kleur op kaart <select value={colorBy} onChange={(e) => setColorBy(e.target.value as 'area' | 'type')}>
        <option value="area">Oppervlak</option><option value="type">Type richtlijn</option>
      </select></label>
      {colorBy === 'type' ? (
        <div className="legend">
          {Object.values(TYPES).map(([label, c]) => <span key={label}><i style={{ background: c }} />{label}</span>)}
        </div>
      ) : features.length > 0 && <>
        <ScaleControls settings={settings} save={save} opacity={0.45} onAuto={() => save({ ...settings, mode: 'spread',
          ...autoRange((settings.palette && PALETTES[settings.palette]) || PALETTES.area, sc.min, sc.max, settings.minSpan) })} />
        <HeatLegend label="Oppervlak deelgebied" unit="ha" sc={sc} />
      </>}
      <MapView loc={loc} setLoc={setLoc} deps={[data, wms, colorBy, JSON.stringify(settings)]} fit={features.length > 0} layers={(g) => {
        if (wms) L.tileLayer.wms(WMS, { layers: 'natura2000', format: 'image/png', transparent: true, opacity: 0.6 }).addTo(g);
        features.forEach((f) => L.geoJSON(f, {
          style: { color: fill(f.properties), weight: 2, fillOpacity: settings.opacity ?? 0.45 },
        }).bindTooltip(escapeHtml(`${f.properties.naam_n2k} (${f.properties.beschermin})`), { sticky: true })
          .on('click', () => setPicked(f.properties)).addTo(g));
      }} />
      <Status busy={busy} error={error} />
      {picked && (
        <div className="box">
          <h3>{picked.naam_n2k}</h3>
          <button className="go" onClick={() => followNatura(picked.naam_n2k).catch((e) => alert(e.message))}>★ Volg dit gebied</button>
          <Table head={['Veld', 'Waarde']} rows={Object.entries(picked)} />
          <p className="muted">Deze API heeft geen historie, alleen de huidige begrenzing.</p>
        </div>
      )}
      {data && (
        <>
          <p>
            {features.length} deelgebied(en) gevonden.
            {data.json.links?.some((l: any) => l.rel === 'next') && ' Er zijn er meer dan 100; maak de straal kleiner.'}
          </p>
          <Table
            head={['Nr', 'Naam', 'Richtlijn', 'Oppervlak (ha)', 'Omtrek (km)', 'Status', 'Staatscourant', 'Sitecode HR', 'Sitecode VR']}
            rows={features.map(({ properties: p }) => [p.nr, p.naam_n2k, p.beschermin, (p.shape_area / 1e4).toFixed(0),
              (p.shape_len / 1000).toFixed(1), p.status, p.staatscour, p.sitecode_h, p.sitecode_v])} />
          <Raw url={data.url} data={data.json} />
        </>
      )}
      <Status busy={meta.busy} error={meta.error} />
      {meta.data != null && <Raw data={meta.data} />}
      <p className="muted">Gebieden: PDOK / RVO Natura 2000 (publiek domein). Een bbox-zoekopdracht geeft ook gebieden die het vak alleen raken.</p>
    </section>
  );
}
