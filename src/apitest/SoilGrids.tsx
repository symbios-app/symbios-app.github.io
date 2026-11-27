import { useState } from 'react';
import L from 'leaflet';
import { MapView, Raw, Status, Table, getJson, useLoad, type PanelProps } from './shared';

const API = 'https://rest.isric.org/soilgrids/v2.0';
const PROPS: Record<string, string> = {
  phh2o: 'pH (water)', cec: 'Kationenuitwisselcapaciteit (CEC)', soc: 'Organische koolstof', nitrogen: 'Stikstof totaal',
  clay: 'Klei', silt: 'Silt', sand: 'Zand', cfvo: 'Grove fragmenten', bdod: 'Bulkdichtheid', ocd: 'Koolstofdichtheid',
  ocs: 'Koolstofvoorraad (0-30 cm)', wv0010: 'Vochtgehalte bij 10 kPa', wv0033: 'Vochtgehalte bij 33 kPa', wv1500: 'Vochtgehalte bij 1500 kPa',
};
const DEPTHS = ['0-5cm', '5-15cm', '15-30cm', '30-60cm', '60-100cm', '100-200cm'];
const VALUES = ['mean', 'Q0.05', 'Q0.5', 'Q0.95', 'uncertainty'];

export default function SoilGrids({ loc, setLoc }: PanelProps) {
  const [layer, setLayer] = useState('phh2o');
  const [depth, setDepth] = useState('0-5cm');
  const [opacity, setOpacity] = useState(0.6);
  const props = useLoad<{ url: string; json: any }>();
  const cls = useLoad<{ url: string; json: any }>();
  const mapLayer = `${layer}_${layer === 'ocs' ? '0-30cm' : depth}_mean`;

  function load() {
    const p = new URLSearchParams({ lon: String(loc.lon), lat: String(loc.lat) });
    Object.keys(PROPS).forEach((x) => p.append('property', x));
    [...DEPTHS, '0-30cm'].forEach((x) => p.append('depth', x));
    VALUES.forEach((x) => p.append('value', x));
    const url = `${API}/properties/query?${p}`;
    props.run(async () => ({ url, json: await getJson(url) }));
  }
  function classify() {
    const url = `${API}/classification/query?lon=${loc.lon}&lat=${loc.lat}&number_classes=10`;
    cls.run(async () => ({ url, json: await getJson(url) }));
  }

  return (
    <section>
      <div className="row">
        <button className="go" onClick={load} disabled={props.busy}>Alle bodemeigenschappen</button>
        <button className="go" onClick={classify} disabled={cls.busy}>Bodemclassificatie (WRB)</button>
        <span className="muted">Fair use: max. 5 aanvragen per minuut.</span>
      </div>
      <div className="row">
        <label>Kaartlaag <select value={layer} onChange={(e) => setLayer(e.target.value)}>
          {Object.entries(PROPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select></label>
        <label>Diepte <select value={depth} onChange={(e) => setDepth(e.target.value)} disabled={layer === 'ocs'}>
          {DEPTHS.map((d) => <option key={d}>{d}</option>)}
        </select></label>
        <label>Dekking <input type="range" min="0" max="1" step="0.1" value={opacity} onChange={(e) => setOpacity(+e.target.value)} /></label>
      </div>
      <MapView loc={loc} setLoc={setLoc} deps={[mapLayer, opacity]} layers={(g) => {
        L.tileLayer.wms(`https://maps.isric.org/mapserv?map=/map/${layer}.map`, {
          layers: mapLayer, format: 'image/png', transparent: true, version: '1.3.0', opacity,
        }).addTo(g);
      }} />
      <img className="legendimg" alt={`Legenda ${mapLayer}`}
        src={`https://maps.isric.org/mapserv?map=/map/${layer}.map&SERVICE=WMS&VERSION=1.3.0&REQUEST=GetLegendGraphic&LAYER=${mapLayer}&FORMAT=image/png&SLD_VERSION=1.1.0`} />

      <Status busy={cls.busy} error={cls.error} />
      {cls.data && (
        <>
          <h3>Classificatie: {cls.data.json.wrb_class_name}</h3>
          {cls.data.json.wrb_class_probability?.map(([name, pct]: [string, number]) => (
            <div className="bar" key={name}><span>{name}</span><i style={{ width: `${pct * 3}px` }} />{pct}%</div>
          ))}
          <Raw url={cls.data.url} data={cls.data.json} />
        </>
      )}

      <Status busy={props.busy} error={props.error} />
      {props.data && <Properties {...props.data} />}
      <p className="muted">Bodemdata: <a href="https://soilgrids.org/">ISRIC SoilGrids 2.0</a> (CC BY 4.0), 250 m modelschatting.</p>
    </section>
  );
}

function Properties({ url, json }: { url: string; json: any }) {
  const layers: any[] = json.properties.layers;
  const empty = layers.every((l) => l.depths.every((d: any) => d.values.mean == null));
  return (
    <>
      {empty && <p className="error">Geen waarden op dit punt (water, bebouwing of buiten dekking). Kies een andere plek.</p>}
      {layers.map((l) => {
        const factor = l.unit_measure.d_factor;
        const conv = (v: number | null | undefined) => (v == null ? null : +(v / factor).toFixed(3));
        const depths = [...l.depths].sort((a: any, b: any) => a.range.top_depth - b.range.top_depth || a.range.bottom_depth - b.range.bottom_depth);
        const max = Math.max(0, ...depths.map((d: any) => conv(d.values.mean) ?? 0));
        return (
          <div key={l.name}>
            <h3>{PROPS[l.name] ?? l.name} <span className="muted">({l.unit_measure.target_units})</span></h3>
            {depths.map((d: any) => (
              <div className="bar" key={d.label}>
                <span>{d.label}</span>
                <i style={{ width: `${max ? ((conv(d.values.mean) ?? 0) / max) * 300 : 0}px` }} />
                {conv(d.values.mean) ?? '–'}
              </div>
            ))}
            {/* uncertainty is een verhouding en wordt niet door d_factor gedeeld */}
            <Table head={['Diepte', ...VALUES]} rows={depths.map((d: any) =>
              [d.label, ...VALUES.map((v) => (v === 'uncertainty' ? d.values[v] : conv(d.values[v])))])} />
          </div>
        );
      })}
      <Raw url={url} data={json} />
    </>
  );
}
