// Historie van één Open-Meteo-variabele op een aangeklikt punt.
import { useEffect, useState } from 'react';
import { Chart, Raw, Status, getJson, useLoad, type Loc } from './shared';
import type { Mode } from './OpenMeteo';

const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
const PERIODS: [string, number][] = [['3 maanden', 92], ['1 jaar', 365], ['5 jaar', 1826]];
// Het archief (ERA5) gebruikt andere bodemlagen dan de weersverwachting.
const ARCHIVE_SOIL: Record<string, string> = {
  soil_temperature_0cm: 'soil_temperature_0_to_7cm', soil_temperature_6cm: 'soil_temperature_0_to_7cm',
  soil_temperature_18cm: 'soil_temperature_7_to_28cm', soil_temperature_54cm: 'soil_temperature_28_to_100cm',
  soil_moisture_0_to_1cm: 'soil_moisture_0_to_7cm', soil_moisture_1_to_3cm: 'soil_moisture_0_to_7cm',
  soil_moisture_3_to_9cm: 'soil_moisture_0_to_7cm', soil_moisture_9_to_27cm: 'soil_moisture_7_to_28cm',
  soil_moisture_27_to_81cm: 'soil_moisture_28_to_100cm',
};
const SUMMED = /precipitation|rain|snowfall|sunshine|evapotranspiration/;
const day = (offset: number) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);

function request(point: Loc, mode: Mode, variable: string, days: number) {
  const group = mode.group === 'daily' ? 'daily' : 'hourly';
  const p = new URLSearchParams({ latitude: String(point.lat), longitude: String(point.lon) });
  let url = mode.url;
  let name = variable;
  const models = mode.params?.models;
  if (mode.name === 'Klimaat (tot 2050)') {
    p.set('start_date', '1950-01-01');
    p.set('end_date', '2050-12-31');
    p.set('models', models!.split(',')[0]);
  } else if (mode.name === 'Ensemble') {
    p.set('models', models!);
    p.set('past_days', '92');
    p.set('forecast_days', '1');
  } else if (mode.url.includes('/v1/forecast') && days <= 92) {
    p.set('past_days', String(days));
    p.set('forecast_days', '1');
  } else {
    // Weer en bodem ouder dan 3 maanden komen uit het archief; dat loopt ongeveer 5 dagen achter.
    const archive = mode.url === ARCHIVE || mode.url.includes('/v1/forecast');
    if (archive) { url = ARCHIVE; name = ARCHIVE_SOIL[variable] ?? variable; }
    p.set('start_date', day(-days));
    p.set('end_date', day(archive ? -6 : -1));
  }
  p.set(group, name);
  return { url: `${url}?${p}`, group, name };
}

export default function History({ point, mode, variable }: { point: Loc; mode: Mode; variable: string }) {
  const [days, setDays] = useState(92);
  const { data, error, busy, run } = useLoad<{ url: string; json: any; name: string; group: string }>();
  useEffect(() => {
    const r = request(point, mode, variable, days);
    run(async () => ({ ...r, json: await getJson(r.url) }));
  }, [point.lat, point.lon, mode.name, variable, days]);

  const fixed = mode.name === 'Klimaat (tot 2050)' || mode.name === 'Ensemble';
  let chart = null;
  const block = data?.json[data.group];
  if (data && block?.[data.name]) {
    let points: [number, number | null][] = block.time.map((t: string, i: number) =>
      [Date.parse(t.length > 10 ? `${t}Z` : `${t}T00:00Z`), block[data.name][i]]);
    let note = '';
    // Lange uurreeksen samenvatten per dag.
    if (points.length > 3000 && data.group === 'hourly') {
      const days = new Map<number, number[]>();
      for (const [t, v] of points) {
        const key = t - (t % 864e5);
        if (!days.has(key)) days.set(key, []);
        if (v != null) days.get(key)!.push(v);
      }
      const sum = SUMMED.test(data.name);
      points = [...days].map(([t, v]) => [t, v.length ? +(v.reduce((a, b) => a + b, 0) / (sum ? 1 : v.length)).toFixed(3) : null]);
      note = sum ? ' – som per dag' : ' – daggemiddelde';
    }
    chart = <Chart title={`Historie ${data.name}${note}`} unit={data.json[`${data.group}_units`]?.[data.name]}
      series={[{ name: data.name, points }]} />;
  }

  return (
    <div className="box">
      <div className="row">
        <b>Punt {point.lat}, {point.lon}</b>
        {!fixed && PERIODS.map(([label, d]) => (
          <button key={d} className={d === days ? 'on' : ''} onClick={() => setDays(d)}>{label}</button>
        ))}
      </div>
      <Status busy={busy} error={error} />
      {chart}
      {data && !chart && <p>Voor deze variabele geeft de API hier geen historie.</p>}
      {data && <Raw url={data.url} data={data.json} />}
    </div>
  );
}
