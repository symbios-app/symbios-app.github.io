import { useEffect, useRef, useState } from 'react';
import type L from 'leaflet';
import History from './History';
import * as Heat from './heat';
import { focusArea } from './areas';
import AreaStats from './AreaStats';
import { PALETTES, paletteFor } from './palette';
import ScaleControls, { useSettings } from './ScaleControls';
import { autoRange, buildScale } from './scale';
import { Chart, HeatLegend, MapView, Raw, Status, Table, getJson, useLoad, type PanelProps } from './shared';

type Group = 'current' | 'hourly' | 'daily';
export type Mode = {
  name: string; url: string; group?: Group; vars: string; on?: number; params?: Record<string, string>;
  range?: [string, string];
};

const day = (offset: number) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const WEATHER = 'temperature_2m relative_humidity_2m dew_point_2m apparent_temperature precipitation rain snowfall precipitation_probability pressure_msl cloud_cover visibility wind_speed_10m wind_direction_10m wind_gusts_10m vapour_pressure_deficit et0_fao_evapotranspiration weather_code';

const MODES: Mode[] = [
  { name: 'Actueel weer', url: FORECAST, group: 'current', on: 99,
    vars: 'temperature_2m relative_humidity_2m apparent_temperature precipitation cloud_cover pressure_msl wind_speed_10m wind_direction_10m wind_gusts_10m weather_code is_day' },
  { name: 'Weer per uur', url: FORECAST, group: 'hourly', vars: WEATHER, on: 2, params: { past_days: '3', forecast_days: '7' } },
  { name: 'Weer per dag', url: FORECAST, group: 'daily', on: 4, params: { past_days: '7', forecast_days: '16' },
    vars: 'temperature_2m_max temperature_2m_min precipitation_sum et0_fao_evapotranspiration rain_sum sunshine_duration daylight_duration uv_index_max wind_speed_10m_max wind_gusts_10m_max shortwave_radiation_sum sunrise sunset' },
  { name: 'Bodem', url: FORECAST, group: 'hourly', on: 9, params: { past_days: '7', forecast_days: '7' },
    vars: 'soil_temperature_0cm soil_temperature_6cm soil_temperature_18cm soil_temperature_54cm soil_moisture_0_to_1cm soil_moisture_1_to_3cm soil_moisture_3_to_9cm soil_moisture_9_to_27cm soil_moisture_27_to_81cm' },
  { name: 'Straling & UV', url: FORECAST, group: 'hourly', on: 4, params: { forecast_days: '5' },
    vars: 'shortwave_radiation direct_radiation diffuse_radiation uv_index direct_normal_irradiance global_tilted_irradiance terrestrial_radiation uv_index_clear_sky sunshine_duration' },
  { name: 'Luchtkwaliteit', url: 'https://air-quality-api.open-meteo.com/v1/air-quality', group: 'hourly', on: 4, params: { past_days: '3', forecast_days: '4' },
    vars: 'pm10 pm2_5 nitrogen_dioxide ammonia ozone carbon_monoxide sulphur_dioxide aerosol_optical_depth dust european_aqi alder_pollen birch_pollen grass_pollen mugwort_pollen ragweed_pollen' },
  { name: 'Historie (ERA5)', url: 'https://archive-api.open-meteo.com/v1/archive', group: 'daily', on: 2, range: [day(-370), day(-6)],
    vars: 'temperature_2m_mean precipitation_sum temperature_2m_max temperature_2m_min et0_fao_evapotranspiration shortwave_radiation_sum wind_speed_10m_max' },
  { name: 'Ensemble', url: 'https://ensemble-api.open-meteo.com/v1/ensemble', group: 'hourly', on: 2, params: { models: 'icon_seamless', forecast_days: '7' },
    vars: 'temperature_2m precipitation wind_speed_10m' },
  { name: 'Klimaat (tot 2050)', url: 'https://climate-api.open-meteo.com/v1/climate', group: 'daily', on: 1, range: ['2020-01-01', '2050-12-31'],
    params: { models: 'EC_Earth3P_HR,MPI_ESM1_2_XR,MRI_AGCM3_2_S' }, vars: 'temperature_2m_max precipitation_sum' },
  { name: 'Overstroming', url: 'https://flood-api.open-meteo.com/v1/flood', group: 'daily', on: 3, params: { past_days: '60', forecast_days: '90' },
    vars: 'river_discharge river_discharge_mean river_discharge_max river_discharge_min' },
  { name: 'Marine (alleen zee)', url: 'https://marine-api.open-meteo.com/v1/marine', group: 'hourly', on: 3, params: { forecast_days: '7' },
    vars: 'wave_height wave_period wave_direction sea_surface_temperature swell_wave_height' },
  { name: 'Hoogte', url: 'https://api.open-meteo.com/v1/elevation', vars: '' },
  { name: 'Plaats zoeken', url: 'https://geocoding-api.open-meteo.com/v1/search', vars: '' },
];

export default function OpenMeteo({ loc, setLoc }: PanelProps) {
  const [i, setI] = useState(0);
  const mode = MODES[i];
  const all = mode.vars.split(' ').filter(Boolean);
  const [picked, setPicked] = useState<string[]>(MODES[0].vars.split(' ').slice(0, 1));
  const [range, setRange] = useState<[string, string]>(['', '']);
  const [query, setQuery] = useState('Oisterwijk');
  const { data, error, busy, run } = useLoad<{ url: string; json: any; mode: Mode }>();

  // Precies één variabele aangevinkt (of Hoogte) → die komt als kleurvlakken op de kaart.
  const heatVar = mode.name === 'Hoogte' ? 'elevation' : mode.group && picked.length === 1 ? picked[0] : '';
  const map = useRef<L.Map | null>(null);
  const [point, setPoint] = useState<typeof loc | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [fine, setFine] = useState(false);
  const heat = useLoad<Heat.Result | null>();
  useEffect(() => {
    // Korte vertraging zodat snel doorklikken geen quota kost.
    const timer = setTimeout(() => heat.run(async () => (heatVar ? Heat.load(map.current!, mode, heatVar, range[1], fine ? 16 : 10) : null)), 500);
    return () => clearTimeout(timer);
  }, [i, heatVar, range[1], refresh, fine]);
  // Alleen tonen als het resultaat bij de huidige keuze hoort.
  const heatData = heat.data && heat.data.key === `${mode.name}|${heatVar}` ? heat.data : null;
  const pick = (l: typeof loc) => { setLoc(l); setPoint(l); };
  const [settings, save] = useSettings(`weer:${mode.name}:${heatVar}`);
  const palette = (settings.palette && PALETTES[settings.palette]) || paletteFor(heatVar);
  const sc = heatData && buildScale(settings, paletteFor(heatVar), heatData.min, heatData.max);

  function choose(n: number) {
    setI(n);
    setPicked(MODES[n].vars.split(' ').slice(0, 1));
    setPoint(null);
    setRange(MODES[n].range ?? ['', '']);
  }

  function load() {
    const p = new URLSearchParams(
      mode.name === 'Plaats zoeken'
        ? { name: query, count: '10', language: 'nl' }
        : { latitude: String(loc.lat), longitude: String(loc.lon), ...mode.params },
    );
    if (mode.group) {
      p.set(mode.group, picked.join(','));
      if (mode.name !== 'Klimaat (tot 2050)') p.set('timezone', 'Europe/Amsterdam');
    }
    if (mode.range) { p.set('start_date', range[0]); p.set('end_date', range[1]); }
    const url = `${mode.url}?${p.toString().replace(/%2C/g, ',')}`;
    run(async () => ({ url, mode, json: await getJson(url) }));
  }

  return (
    <section>
      <div className="row">
        {MODES.map((m, n) => <button key={m.name} className={n === i ? 'on' : ''} onClick={() => choose(n)}>{m.name}</button>)}
      </div>
      <div className="row">
        {all.map((v) => (
          <label key={v}>
            <input type="checkbox" checked={picked.includes(v)}
              onChange={() => setPicked(picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v])} />{v}
          </label>
        ))}
      </div>
      <div className="row">
        {mode.range && (
          <>
            <label>Van <input type="date" value={range[0]} onChange={(e) => setRange([e.target.value, range[1]])} /></label>
            <label>Tot <input type="date" value={range[1]} onChange={(e) => setRange([range[0], e.target.value])} /></label>
          </>
        )}
        {mode.name === 'Plaats zoeken' && <input value={query} onChange={(e) => setQuery(e.target.value)} />}
        <button className="go" onClick={load} disabled={busy || (!!mode.group && !picked.length)}>Ophalen</button>
      </div>
      <div className="row">
        {heatVar ? <button onClick={() => setRefresh(refresh + 1)}>Kaartkleuren laden voor dit gebied</button>
          : mode.group && <span className="muted">Vink precies één variabele aan om die als kleuren op de kaart te zien.</span>}
        {heatVar && <label><input type="checkbox" checked={fine} onChange={() => setFine(!fine)} />Fijne kaart (ongeveer 3× zoveel aanvragen)</label>}
        {heatVar && <span className="muted">Klik op de kaart voor de historie op dat punt.</span>}
        {heatData && <span className="muted">{heatData.fetched} punten opgehaald, {heatData.cached} uit de browser (15 min bewaard).</span>}
      </div>
      {heatData && sc && (
        <>
          <ScaleControls smooth settings={settings} save={save} opacity={0.7}
            onAuto={() => save({ ...settings, mode: 'spread', ...autoRange(palette, heatData.min, heatData.max, settings.minSpan) })} />
          <HeatLegend label={heatData.label} unit={heatData.unit} sc={sc} />
          {focusArea() && <AreaStats mean={heatData.mean} min={heatData.min} max={heatData.max} unit={heatData.unit} />}
        </>
      )}
      <MapView loc={loc} setLoc={pick} mapRef={map} deps={[heatData, JSON.stringify(settings)]}
        layers={(g) => { if (heatData && sc) Heat.draw(g, heatData, sc, settings.opacity ?? 0.7, settings.smooth ?? 1); }} />
      {heatVar && <Status busy={heat.busy} error={heat.error} />}
      {point && heatVar && mode.name !== 'Hoogte' && <History point={point} mode={mode} variable={heatVar} />}
      {point && mode.name === 'Hoogte' && <p className="muted">Hoogte heeft geen historie.</p>}
      <Status busy={busy} error={error} />
      {data && <Result {...data} setLoc={setLoc} />}
      <p className="muted">Weerdata: <a href="https://open-meteo.com/">Open-Meteo.com</a> (CC BY 4.0, niet-commercieel, max. 600/min, 5.000/uur, 10.000/dag).</p>
    </section>
  );
}

function Result({ url, json, mode, setLoc }: { url: string; json: any; mode: Mode; setLoc: PanelProps['setLoc'] }) {
  let body = null;
  if (mode.name === 'Hoogte') {
    body = <p>Maaiveldhoogte: <b>{json.elevation?.[0]} m</b></p>;
  } else if (mode.name === 'Plaats zoeken') {
    body = (
      <ul>
        {(json.results ?? []).map((r: any) => (
          <li key={r.id}>
            <button onClick={() => setLoc({ lat: r.latitude, lon: r.longitude })}>Kies</button>{' '}
            {r.name}, {r.admin1}, {r.country} ({r.latitude}, {r.longitude}, {r.elevation} m)
          </li>
        ))}
        {!json.results && <li>Niets gevonden.</li>}
      </ul>
    );
  } else if (mode.group === 'current') {
    body = <Table head={['Variabele', 'Waarde', 'Eenheid']}
      rows={Object.entries(json.current).map(([k, v]) => [k, v, json.current_units[k]])} />;
  } else if (mode.group) {
    const block = json[mode.group];
    const units = json[`${mode.group}_units`];
    const times = block.time.map((t: string) => Date.parse(t.length > 10 ? `${t}Z` : `${t}T00:00Z`));
    // Ensemble- en klimaatantwoorden hebben meerdere kolommen per variabele (leden/modellen).
    const requested = new URL(url).searchParams.get(mode.group)!.split(',');
    body = requested.map((v) => {
      const cols = Object.keys(block).filter((k) => k === v || k.startsWith(`${v}_member`) ||
        (mode.params?.models?.split(',').some((m) => k === `${v}_${m}`) ?? false));
      if (!cols.length) return null;
      if (typeof block[cols[0]][0] === 'string') {
        return <Table key={v} head={['Datum', v]} rows={block.time.map((t: string, n: number) => [t, block[v][n]])} />;
      }
      return <Chart key={v} title={v} unit={units[cols[0]]}
        series={cols.map((c) => ({
          name: c === v ? v : c.slice(v.length + 1),
          points: times.map((t: number, n: number) => [t, block[c][n]] as [number, number | null]),
        }))} />;
    });
  }
  return <>{body}<Raw url={url} data={json} /></>;
}
