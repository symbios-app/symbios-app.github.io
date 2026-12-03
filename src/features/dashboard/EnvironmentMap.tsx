// Kaart van de omgeving van de plek: kies wat je wilt zien (weer, lucht, bodem) en wanneer (nu of een dag).
import { lazy, useMemo, useRef, useState } from 'react';
import { formatDate, formatNumber } from '../../charts/format';
import { downloadCsv } from '../../charts/export';
import { useLocale, useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { position, useFixedScale } from './fixedScale';
import {
  GRID_VARIABLES, MIN_CELL_KM, gridAround, gridForView, loadGrid, momentRange, type Box, type Grid, type GridGroup, type GridValues, type GridVariable, type Hue,
} from '../../data/live/grid';
import { mapStyle } from '../../data/local';
import type { Area } from '../../data/types';
import { Link } from 'react-router';
import { SOURCES } from '../../data/variables';
import { Button, DataTable, ErrorState, Segmented, Select, SourceInfo } from '../../ui/components';
import Lazy from '../map/Lazy';
import type { Wms } from './GridMapView';
import { today } from './useSources';

const GridMapView = lazy(() => import('./GridMapView'));

export type MapLayer = GridVariable | 'ph' | 'cec';

const SOILGRIDS = 'https://maps.isric.org/mapserv';
const WMS: Record<'ph' | 'cec', Wms> = {
  ph: { url: `${SOILGRIDS}?map=/map/phh2o.map`, layers: 'phh2o_0-5cm_mean', attribution: 'ISRIC SoilGrids' },
  cec: { url: `${SOILGRIDS}?map=/map/cec.map`, layers: 'cec_0-5cm_mean', attribution: 'ISRIC SoilGrids' },
};
const isWms = (layer: MapLayer): layer is 'ph' | 'cec' => layer === 'ph' || layer === 'cec';

/**
 * De klassekleuren van de SoilGrids-kaartstijl (uit hun legenda gelezen, zonder de klasse "geen gegevens"),
 * met een paar klassegrenzen als labels. pH staat in SoilGrids ×10; CEC in mmol(c)/kg, hier cmol(c)/kg.
 */
const WMS_LEGEND: Record<'ph' | 'cec', { colors: string[]; ticks: number[]; unit: string }> = {
  ph: {
    colors: ['#f0f63d', '#f1ee2d', '#f1e51c', '#ebe51a', '#e0e41b', '#c0df28', '#a5db36', '#8dd645', '#86d44e', '#81d255', '#72c94c', '#62c042',
      '#54b93a', '#4bb736', '#42b532', '#39b32f', '#36ad31', '#35a536', '#359d3b', '#329a3d', '#2f993f', '#2c9840', '#2a9945', '#2fa45f',
      '#34b07a', '#36b993', '#30b6a4', '#28b6b5', '#1bc1c7', '#0fccd9'],
    ticks: [3.4, 5.7, 6.5, 7.6, 9.2],
    unit: 'pH',
  },
  cec: {
    colors: ['#edf8fb', '#e6f3f8', '#deedf5', '#d7e8f2', '#cfe2ef', '#c8ddec', '#c0d7e9', '#b9d1e6', '#b2cce2', '#adc4df', '#a8bddb', '#a3b6d7',
      '#9eafd3', '#99a8d0', '#94a1cc', '#8f9ac8', '#8c92c4', '#8b8ac0', '#8b81bc', '#8a79b8', '#8a71b4', '#8968b0', '#8960ac', '#8858a8',
      '#8e50aa', '#9748ad', '#9f40b1', '#a837b4', '#b02fb7', '#b927bb', '#c11fbe', '#ca17c2'],
    ticks: [1.1, 16, 24, 36, 85],
    unit: 'cmol(c)/kg',
  },
};

/** Sequentieel: één tint van licht naar donker. */
const RAMPS: Record<Hue, [string, string]> = { blue: ['#e3eef9', '#0d4a8f'], orange: ['#fde8d6', '#8f3a08'], purple: ['#f3e3ef', '#5e2154'] };
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export function rampColor(hue: Hue, t: number) {
  const [a, b] = RAMPS[hue].map(rgb);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, '0')).join('')}`;
}

export default function EnvironmentMap({ area, layers, layer: wanted, moment: wantedMoment, onChange }: {
  area: Area; layers: MapLayer[]; layer: string; moment: string; onChange: (part: { layer?: string; moment?: string }) => void;
}) {
  const t = useMessages();
  const d = t.dash;
  const locale = useLocale();
  const layer = (layers as string[]).includes(wanted) ? (wanted as MapLayer) : layers[0];
  const spec = isWms(layer) ? null : GRID_VARIABLES[layer];
  const range = spec ? momentRange(spec.group, today()) : null;
  const moment = wantedMoment !== 'now' && range && wantedMoment >= range.min && wantedMoment <= range.max ? wantedMoment : 'now';
  const home = useMemo(() => gridAround(area), [area]);
  // Na inzoomen of schuiven (en 2 seconden stilstaan) het raster over de zichtbare uitsnede, zo fijn als het model toelaat.
  const [view, setView] = useState<Box | null>(null);
  // SoilGrids-lagen zijn 250 m; de modellen hun eigen celgrootte.
  const minKm = spec ? MIN_CELL_KM[spec.group][moment === 'now' ? 'now' : 'day'] : 0.25;
  const style = mapStyle.use();
  const [atMax, setAtMax] = useState(false);
  const wantedGrid = useMemo(() => (view ? gridForView(view, minKm) : home), [view, minKm, home]);
  const gridKey = `${wantedGrid.points.length}:${wantedGrid.points[0].lat.toFixed(3)}:${wantedGrid.points[0].lon.toFixed(3)}:${wantedGrid.step.lat.toFixed(4)}`;

  const result = useAsync(spec ? `raster:${spec.group}:${moment}:${gridKey}` : '', async () => (spec ? loadGrid(wantedGrid, spec.group, moment) : null));
  // Zolang een fijner raster laadt, blijft het vorige staan (als het dezelfde bron en hetzelfde moment is).
  const kept = useRef<{ grid: Grid; data: GridValues; group: GridGroup; moment: string } | null>(null);
  if (result.data && spec && kept.current?.data !== result.data) kept.current = { grid: wantedGrid, data: result.data, group: spec.group, moment };
  const shown = result.data ? { grid: wantedGrid, data: result.data }
    : kept.current && spec && kept.current.group === spec.group && kept.current.moment === moment ? kept.current : null;
  const refining = !result.data && !result.error && !!shown;
  const grid = shown?.grid ?? wantedGrid;
  const values = (!isWms(layer) && shown?.data.values[layer]) || null;

  const unit = spec ? (spec.unit === 'km/u' ? d.kmh : spec.unit) : '';
  const number = (v: number | null) => (v === null ? '–' : `${formatNumber(v, spec?.digits ?? 1, locale)} ${unit}`.trim());
  const compass = (deg: number | null | undefined) => (deg == null ? '' : d.compass[Math.round(deg / 45) % 8]);

  // De kleurschaal staat vast per gebied, meetwaarde, moment en modeltijd: inzoomen en schuiven laden een
  // fijner raster, maar dezelfde kleur betekent dan nog steeds dezelfde waarde.
  const scaleKey = spec && values ? [area.ref, layer, moment, moment === 'now' ? shown?.data.time ?? '' : ''].join('|') : '';
  const fixedScale = useFixedScale(scaleKey, values);
  const scale = useMemo(() => {
    if (!spec || !fixedScale || !values) return null;
    const colors = values.map((v) => (v === null ? null : rampColor(spec.hue, position(v, fixedScale))));
    return { ...fixedScale, colors };
  }, [values, spec, fixedScale?.min, fixedScale?.max, fixedScale?.below, fixedScale?.above]); // eslint-disable-line react-hooks/exhaustive-deps

  const point = (i: number) => `${formatNumber(grid.points[i].lat, 3, locale)}, ${formatNumber(grid.points[i].lon, 3, locale)}`;
  const directions = shown?.data.directions;
  // Vast per raster en waarden, zodat de kaart niet bij elke herteken opnieuw tekent.
  const labels = useMemo(() => grid.points.map((_, i) => {
    const v = values?.[i] ?? null;
    const dir = layer === 'wind' ? directions?.[i] : null;
    return `${number(v)}${dir != null ? ` ${d.windFrom(compass(dir))}` : ''}`;
    // number en compass hangen alleen af van taal en eenheid.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [grid, values, layer, directions, locale, unit]);
  const rows = grid.points.map((p, i) => ({ i, ...p, value: values?.[i] ?? null, direction: shown?.data.directions[i] ?? null }));
  const when = moment === 'now'
    ? (shown?.data.time ? `${formatDate(shown.data.time.slice(0, 10), 'day', locale)} ${shown.data.time.slice(11, 16)}` : '')
    : formatDate(moment, 'day', locale);
  const name = t.dash.envLayers[layer];

  return (
    <section className="section" aria-labelledby={`omgeving-${layers[0]}`}>
      <h2 id={`omgeving-${layers[0]}`}>{d.envTitle}</h2>
      <div className="row envmap-controls">
        <Select<MapLayer> label={d.envLayer} value={layer} onChange={(l) => onChange({ layer: l })} options={layers.map((l) => ({ value: l, label: d.envLayers[l] }))} />
        {range && (
          <>
            <Segmented
              label={d.envMoment}
              value={moment === 'now' ? 'now' : 'day'}
              onChange={(m) => onChange({ moment: m === 'now' ? 'now' : range.max })}
              options={[{ value: 'now', label: d.envNow }, { value: 'day', label: d.envDay }]}
            />
            {moment !== 'now' && (
              <label className="field">
                <span>{d.envDate}</span>
                <input className="input" type="date" min={range.min} max={range.max} value={moment} onChange={(e) => e.target.value && onChange({ moment: e.target.value })} />
              </label>
            )}
          </>
        )}
      </div>

      <div className="mapgrid">
        <Lazy className="map map-detail">
          <GridMapView
            area={area}
            home={home}
            grid={grid}
            onView={setView}
            colors={scale?.colors ?? []}
            labels={labels}
            wms={isWms(layer) ? WMS[layer] : undefined}
            label={`${d.envTitle}: ${name}`}
            arrows={layer === 'wind' ? directions : undefined}
            minKm={minKm}
            style={style}
            onLimit={setAtMax}
          />
        </Lazy>
        <div className="layers envmap-side">
          <h3 className="card-title">{name}</h3>
          {isWms(layer) ? (
            <>
              <div className="envmap-legend" role="img" aria-label={d.envWmsLegend(name, `${formatNumber(WMS_LEGEND[layer].ticks[0], 1, locale)}–${formatNumber(WMS_LEGEND[layer].ticks.at(-1)!, 1, locale)} ${WMS_LEGEND[layer].unit}`)}
                style={{ background: `linear-gradient(90deg, ${WMS_LEGEND[layer].colors.join(', ')})` }} />
              <p className="envmap-scale small num" aria-hidden="true">
                {WMS_LEGEND[layer].ticks.map((tick) => <span key={tick}>{formatNumber(tick, tick < 10 ? 1 : 0, locale)}</span>)}
              </p>
              <p className="small">{d.envWmsUnit[layer]}</p>
              <p className="muted small">{d.envWmsNote}</p>
            </>
          ) : result.error ? (
            <ErrorState message={t.data.sourceError(spec!.group === 'air' ? SOURCES.cams.name : SOURCES.openmeteo.name, null)} onRetry={result.retry} />
          ) : !shown ? (
            <p className="muted small" role="status">{t.data.loadingFrom(spec!.group === 'air' ? SOURCES.cams.name : SOURCES.openmeteo.name)}</p>
          ) : scale ? (
            <>
              <div className="envmap-legend" aria-hidden="true" style={{ background: `linear-gradient(90deg, ${rampColor(spec!.hue, 0)}, ${rampColor(spec!.hue, 1)})` }} />
              <p className="envmap-scale small num">
                <span>{scale.below ? `≤ ${number(scale.min)}` : number(scale.min)}</span>
                <span>{scale.above ? `≥ ${number(scale.max)}` : number(scale.max)}</span>
              </p>
              <p className="muted small">{d.envScaleFixed}</p>
              <p className="small">{d.envWhen(when)}</p>
              {d.envNotes[layer] && <p className="muted small">{moment === 'now' ? d.envNotes[layer]!.now : d.envNotes[layer]!.day}</p>}
            </>
          ) : <p className="muted small">{d.noData}</p>}
          <p className="muted small" role="status">{atMax ? d.envAtMax(formatNumber(minKm, minKm < 1 ? 2 : 0, locale)) : ''}</p>
          <p className="small no-print"><Link to="/instellingen#kaarten">{d.envStyleLink}</Link></p>
          {!isWms(layer) && (
            <>
              <p className="muted small" role="status">{refining ? d.envRefining : ''}</p>
              <p className="muted small">{d.envExplain(grid.points.length, formatNumber(grid.step.km, grid.step.km < 10 ? 1 : 0, locale))}</p>
              <p className="muted small">{d.envZoomHint(formatNumber(minKm, 0, locale))}</p>
            </>
          )}
        </div>
      </div>

      {!isWms(layer) && shown && (
        <details className="envmap-table">
          <summary>{d.envTable}</summary>
          <div className="row">
            <Button variant="ghost" onClick={() => downloadCsv(`${area.name}-${name}-${moment}`, [
              [d.envPoint, d.envValue, unit, ...(layer === 'wind' ? [d.envDirection] : [])],
              ...rows.map((r) => [`${r.lat.toFixed(3)}, ${r.lon.toFixed(3)}`, r.value, unit, ...(layer === 'wind' ? [r.direction] : [])]),
            ], locale)}>CSV</Button>
          </div>
          <DataTable
            stack
            caption={`${name}, ${when}`}
            rows={rows}
            rowKey={(r) => String(r.i)}
            columns={[
              { key: 'point', label: d.envPoint, render: (r) => point(r.i) },
              { key: 'value', label: d.envValue, align: 'right', render: (r) => number(r.value) },
              ...(layer === 'wind' ? [{ key: 'dir', label: d.envDirection, render: (r: (typeof rows)[number]) => compass(r.direction) || '–' }] : []),
            ]}
          />
        </details>
      )}
      <SourceInfo source={isWms(layer) ? SOURCES.soilgrids.name : spec!.group === 'air' ? SOURCES.cams.name : moment === 'now' ? d.envForecastSource : SOURCES.openmeteo.name} tier={3} />
    </section>
  );
}
