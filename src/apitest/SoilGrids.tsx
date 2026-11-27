import { useEffect, useState } from 'react';
import L from 'leaflet';
import { HeatLegend, MapView, Raw, Status, Table, getJson, heatColor, useLoad, type Loc, type PanelProps } from './shared';

const API = 'https://rest.isric.org/soilgrids/v2.0';
// naam, d_factor (kaartwaarde ÷ factor = eenheid), eenheid, kleurbereik in die eenheid
const PROPS: Record<string, [string, number, string, number, number]> = {
  phh2o: ['pH (water)', 10, 'pH', 4, 7.5],
  cec: ['Kationenuitwisselcapaciteit (CEC)', 10, 'cmol/kg', 5, 40],
  soc: ['Organische koolstof', 10, 'g/kg', 5, 100],
  nitrogen: ['Stikstof totaal', 100, 'g/kg', 1, 8],
  clay: ['Klei', 10, '%', 0, 50],
  silt: ['Silt', 10, '%', 0, 70],
  sand: ['Zand', 10, '%', 10, 90],
  cfvo: ['Grove fragmenten', 10, 'vol%', 0, 20],
  bdod: ['Bulkdichtheid', 100, 'kg/dm³', 0.8, 1.7],
  ocd: ['Koolstofdichtheid', 10, 'hg/m³', 10, 80],
  ocs: ['Koolstofvoorraad (0-30 cm)', 10, 'kg/m²', 2, 15],
  wv0010: ['Vochtgehalte bij 10 kPa', 10, 'vol%', 10, 50],
  wv0033: ['Vochtgehalte bij 33 kPa', 10, 'vol%', 5, 45],
  wv1500: ['Vochtgehalte bij 1500 kPa', 10, 'vol%', 2, 25],
};
const DEPTHS = ['0-5cm', '5-15cm', '15-30cm', '30-60cm', '60-100cm', '100-200cm'];
const VALUES = ['mean', 'Q0.05', 'Q0.5', 'Q0.95', 'uncertainty'];

/** Eigen kleurschaal (rood → blauw) die de ISRIC-kaartserver op het raster toepast. */
function sld(layer: string, min: number, max: number) {
  const steps = 12;
  const entry = (c: string, q: number) => `<ColorMapEntry color="${c}" quantity="${Math.round(q)}"/>`;
  const entries = [entry(heatColor(0), -30000)];
  for (let i = 0; i < steps; i++) entries.push(entry(heatColor(i / (steps - 1)), min + ((max - min) * i) / steps));
  entries.push(entry(heatColor(1), max), entry(heatColor(1), 30000));
  return `<StyledLayerDescriptor version="1.0.0" xmlns="http://www.opengis.net/sld"><NamedLayer><Name>${layer}</Name><UserStyle><FeatureTypeStyle><Rule><RasterSymbolizer><ColorMap>${entries.join('')}</ColorMap></RasterSymbolizer></Rule></FeatureTypeStyle></UserStyle></NamedLayer></StyledLayerDescriptor>`;
}

const query = (loc: Loc, props: string[], depths: string[], values: string[]) => {
  const p = new URLSearchParams({ lon: String(loc.lon), lat: String(loc.lat) });
  props.forEach((x) => p.append('property', x));
  depths.forEach((x) => p.append('depth', x));
  values.forEach((x) => p.append('value', x));
  return `${API}/properties/query?${p}`;
};

export default function SoilGrids({ loc, setLoc }: PanelProps) {
  const [layer, setLayer] = useState('phh2o');
  const [depth, setDepth] = useState('0-5cm');
  const [opacity, setOpacity] = useState(0.65);
  const [range, setRange] = useState<[number, number]>([PROPS.phh2o[3], PROPS.phh2o[4]]);
  const [point, setPoint] = useState<Loc | null>(null);
  const one = useLoad<{ url: string; json: any }>();
  const all = useLoad<{ url: string; json: any }>();
  const cls = useLoad<{ url: string; json: any }>();
  const [name, factor, unit] = PROPS[layer];
  const mapLayer = `${layer}_${layer === 'ocs' ? '0-30cm' : depth}_mean`;

  // Aangeklikt punt: alle diepten van de gekozen eigenschap.
  useEffect(() => {
    if (!point) return;
    const url = query(point, [layer], layer === 'ocs' ? ['0-30cm'] : DEPTHS, VALUES);
    one.run(async () => ({ url, json: await getJson(url) }));
  }, [point, layer]);

  function choose(next: string) {
    setLayer(next);
    setRange([PROPS[next][3], PROPS[next][4]]);
  }
  function loadAll() {
    const url = query(loc, Object.keys(PROPS), [...DEPTHS, '0-30cm'], VALUES);
    all.run(async () => ({ url, json: await getJson(url) }));
  }
  function classify() {
    const url = `${API}/classification/query?lon=${loc.lon}&lat=${loc.lat}&number_classes=10`;
    cls.run(async () => ({ url, json: await getJson(url) }));
  }

  return (
    <section>
      <div className="row">
        <label>Op de kaart <select value={layer} onChange={(e) => choose(e.target.value)}>
          {Object.entries(PROPS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
        </select></label>
        <label>Diepte <select value={depth} onChange={(e) => setDepth(e.target.value)} disabled={layer === 'ocs'}>
          {DEPTHS.map((d) => <option key={d}>{d}</option>)}
        </select></label>
        <label>Rood bij <input type="number" step="any" value={range[0]} onChange={(e) => setRange([+e.target.value, range[1]])} /></label>
        <label>Blauw bij <input type="number" step="any" value={range[1]} onChange={(e) => setRange([range[0], +e.target.value])} /></label>
        <label>Dekking <input type="range" min="0" max="1" step="0.05" value={opacity} onChange={(e) => setOpacity(+e.target.value)} /></label>
      </div>
      <div className="row">
        <button className="go" onClick={loadAll} disabled={all.busy}>Alle bodemeigenschappen</button>
        <button className="go" onClick={classify} disabled={cls.busy}>Bodemclassificatie (WRB)</button>
        <span className="muted">Klik op de kaart voor het dieptprofiel. Fair use: max. 5 aanvragen per minuut.</span>
      </div>
      <HeatLegend label={`${name}, ${layer === 'ocs' ? '0-30cm' : depth}`} low={`${range[0]} ${unit}`} high={`${range[1]} ${unit}`} />
      <MapView loc={loc} setLoc={(l) => { setLoc(l); setPoint(l); }} deps={[mapLayer, opacity, range[0], range[1]]} layers={(g) => {
        if (!(range[1] > range[0])) return;
        L.tileLayer.wms(`https://maps.isric.org/mapserv?map=/map/${layer}.map`, {
          layers: mapLayer, format: 'image/png', transparent: true, version: '1.1.1', opacity,
          SLD_BODY: sld(mapLayer, range[0] * factor, range[1] * factor),
        } as L.WMSOptions).addTo(g);
      }} />

      {point && (
        <div className="box">
          <p><b>Punt {point.lat}, {point.lon}</b> <span className="muted">SoilGrids is een momentopname: er is geen historie in de tijd, wel het verloop met de diepte.</span></p>
          <Status busy={one.busy} error={one.error} />
          {one.data && <Properties {...one.data} />}
        </div>
      )}

      <Status busy={cls.busy} error={cls.error} />
      {cls.data && (
        <>
          <h3>Classificatie: {cls.data.json.wrb_class_name ?? 'onbekend'}</h3>
          {cls.data.json.wrb_class_probability?.map(([cl, pct]: [string, number]) => (
            <div className="bar" key={cl}><span>{cl}</span><i style={{ width: `${pct * 3}px` }} />{pct}%</div>
          ))}
          <Raw url={cls.data.url} data={cls.data.json} />
        </>
      )}

      <Status busy={all.busy} error={all.error} />
      {all.data && <Properties {...all.data} />}
      <p className="muted">Bodemdata: <a href="https://soilgrids.org/">ISRIC SoilGrids 2.0</a> (CC BY 4.0), 250 m modelschatting.</p>
    </section>
  );
}

function Properties({ url, json }: { url: string; json: any }) {
  const layers: any[] = json.properties?.layers ?? [];
  const empty = layers.every((l) => l.depths.every((d: any) => d.values.mean == null));
  return (
    <>
      {empty && <p className="error">Geen waarden op dit punt (water, bebouwing of buiten dekking). Kies een andere plek.</p>}
      {layers.map((l) => {
        const factor = l.unit_measure.d_factor || 1;
        const conv = (v: number | null | undefined) => (v == null ? null : +(v / factor).toFixed(3));
        const depths = [...l.depths].sort((a: any, b: any) => a.range.top_depth - b.range.top_depth || a.range.bottom_depth - b.range.bottom_depth);
        const max = Math.max(0, ...depths.map((d: any) => conv(d.values.mean) ?? 0));
        return (
          <div key={l.name}>
            <h3>{PROPS[l.name]?.[0] ?? l.name} <span className="muted">({l.unit_measure.target_units})</span></h3>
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
