// Instellingen: taal en weergave, grafieken, eenheden, kaarten, leesbaarheid en (onder Geavanceerd) de standaardkeuzes
// die overal gelden. Alles in de eigen browser bewaard (src/data/local.ts, Defaults).
import { useId, useState, type ReactNode } from 'react';
import { useMessages, usePreferences, type ScoreAs, type Theme } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import {
  DEFAULT_MAP_STYLE, DEFAULT_PERIODS, DEFAULT_STEPS, FORECAST_METHODS, mapStyle, resetDefaults, setDefaults, setMapStyle, useDefaults,
  type Defaults, type MapStyle,
} from '../../data/local';
import { Button, Select, Segmented } from '../../ui/components';
import { rampColor } from '../dashboard/EnvironmentMap';

/** Klein voorbeeld: 4 × 3 cellen met dezelfde kleuren en dezelfde vervaging als op de kaart. */
function Preview({ style, label }: { style: MapStyle; label: string }) {
  const filter = useId().replace(/:/g, '');
  const values = [0.1, 0.35, 0.6, 0.85, 0.3, 0.55, 0.9, 0.7, 0.5, 0.8, 1, 0.65];
  const blur = (style.fade / 100) * 40 * 0.6;
  return (
    <svg className="settings-preview" viewBox="0 0 160 120" role="img" aria-label={label}>
      <defs>
        <filter id={filter} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation={blur / 2} /></filter>
        <clipPath id={`${filter}-clip`}><rect width="160" height="120" rx="8" /></clipPath>
      </defs>
      <rect width="160" height="120" rx="8" className="settings-preview-bg" />
      <g clipPath={`url(#${filter}-clip)`}>
        {style.cells && (
          <g filter={blur > 0.5 ? `url(#${filter})` : undefined} opacity={0.85}>
            {values.map((v, i) => (
              <rect key={i} x={(i % 4) * 40} y={Math.floor(i / 4) * 40} width="40" height="40" fill={rampColor('blue', v)}
                stroke={blur > 0.5 ? 'none' : 'var(--surface)'} strokeOpacity={0.6} />
            ))}
          </g>
        )}
        {style.points && values.map((v, i) => (
          <circle key={i} cx={(i % 4) * 40 + 20} cy={Math.floor(i / 4) * 40 + 20} r="7" fill={rampColor('blue', v)} stroke="var(--text)" strokeOpacity="0.55" strokeWidth="1.5" />
        ))}
      </g>
    </svg>
  );
}

/** De standaardkeuzes voor periodes en voorspellen. */
function Advanced() {
  const t = useMessages();
  const s = t.settings;
  const d = useDefaults();
  const set = <K extends keyof Defaults>(key: K) => (value: Defaults[K]) => setDefaults({ [key]: value } as Partial<Defaults>);
  return (
    <section className="section card" id="geavanceerd" aria-labelledby="geavanceerd-kop">
      <h2 id="geavanceerd-kop" className="card-title">{s.advanced}</h2>
      <p className="muted small">{s.advancedLead}</p>
      <fieldset className="settings-fields settings-grid">
        <legend>{s.periods}</legend>
        <Select label={s.defaultPeriod} value={d.period} onChange={set('period')} options={DEFAULT_PERIODS.map((value) => ({ value, label: t.dash.times[value] }))} />
        <Select label={s.defaultStep} value={d.step} onChange={set('step')} options={DEFAULT_STEPS.map((value) => ({ value, label: t.dash.steps[value] }))} />
      </fieldset>
      <fieldset className="settings-fields settings-grid">
        <legend>{s.forecast}</legend>
        <Select label={t.analysis.method} value={d.method} onChange={set('method')} options={FORECAST_METHODS.map((value) => ({ value, label: t.analysis.methods[value] }))} />
        <Select label={t.analysis.horizon} value={d.horizon} onChange={set('horizon')} options={(['3', '6', '12', '24'] as const).map((value) => ({ value, label: t.analysis.months(Number(value)) }))} />
        <Select label={t.analysis.base} value={d.base} onChange={set('base')} options={(['3', '5', '0'] as const).map((value) => ({ value, label: value === '0' ? t.analysis.allData : t.analysis.years(Number(value)) }))} />
      </fieldset>
    </section>
  );
}

const WEIGHT_KEYS = { air: 'weightAir', water: 'weightWater', soil: 'weightSoil', climate: 'weightClimate' } as const;

/** Hoe de toestand berekend wordt: luchtgrenzen en gewicht per thema (shared/score.ts, health). */
function ScoreSettings() {
  const t = useMessages();
  const s = t.settings;
  const d = useDefaults();
  const total = Object.values(WEIGHT_KEYS).reduce((a, key) => a + d[key], 0);
  return (
    <section className="section card" id="score" aria-labelledby="score-kop">
      <h2 id="score-kop" className="card-title">{s.score}</h2>
      <p className="muted small">{s.scoreLead}</p>
      <div className="row">
        <Select<Defaults['air']> label={s.air} value={d.air} onChange={(air) => setDefaults({ air })}
          options={(['who', 'eu2030', 'eu'] as const).map((value) => ({ value, label: s.airOptions[value] }))} />
      </div>
      <p className="muted small">{s.airHelp}</p>
      <fieldset className="settings-fields settings-grid">
        <legend>{s.weights}</legend>
        {(Object.keys(WEIGHT_KEYS) as (keyof typeof WEIGHT_KEYS)[]).map((theme) => {
          const key = WEIGHT_KEYS[theme];
          // Minstens één thema telt mee: het laatste kan niet naar 0.
          const last = total === d[key];
          return (
            <label key={theme} className="field settings-range">
              <span>{s.weightOf(t.themes[theme], d[key])}</span>
              <input type="range" min={last ? 5 : 0} max={100} step={5} value={d[key]}
                onChange={(e) => setDefaults({ [key]: Number(e.target.value) })} aria-valuetext={String(d[key])} />
            </label>
          );
        })}
      </fieldset>
      <p className="muted small">{s.weightsHelp}{Object.values(WEIGHT_KEYS).some((key) => total === d[key]) && ` ${s.atLeastOneTheme}`}</p>
    </section>
  );
}

/** Een vinkje voor een aan/uit-instelling. */
function Check({ name, children }: { name: { [K in keyof Defaults]: Defaults[K] extends boolean ? K : never }[keyof Defaults]; children: ReactNode }) {
  const d = useDefaults();
  return (
    <label className="check">
      <input type="checkbox" checked={d[name]} onChange={(e) => setDefaults({ [name]: e.target.checked })} />
      {children}
    </label>
  );
}

export default function Settings() {
  const t = useMessages();
  const s = t.settings;
  const { lang, setLang, theme, setTheme, scoreAs, setScoreAs } = usePreferences();
  const style = mapStyle.use();
  const d = useDefaults();
  const set = <K extends keyof Defaults>(key: K) => (value: Defaults[K]) => setDefaults({ [key]: value } as Partial<Defaults>);
  // Geavanceerd staat dicht, behalve als een link er rechtstreeks naartoe wijst.
  const [advanced, setAdvanced] = useState(() => typeof location !== 'undefined' && location.hash === '#geavanceerd');
  useTitle(s.title);
  const onlyOne = (key: 'cells' | 'points') => style[key] && !style[key === 'cells' ? 'points' : 'cells'];

  return (
    <div className="page">
      <div className="page-head">
        <h1>{s.title}</h1>
        <p className="muted">{s.lead}</p>
      </div>

      <section className="section card" aria-labelledby="taal-weergave">
        <h2 id="taal-weergave" className="card-title">{s.general}</h2>
        <div className="row">
          <Segmented label={t.app.language} value={lang} onChange={setLang}
            options={[{ value: 'nl', label: 'Nederlands' }, { value: 'en', label: 'English' }]} />
          <Segmented<Theme> label={t.app.theme} value={theme} onChange={setTheme}
            options={[{ value: 'system', label: t.app.themeSystem }, { value: 'light', label: t.app.themeLight }, { value: 'dark', label: t.app.themeDark }]} />
          <Segmented<ScoreAs> label={s.scoreAs} value={scoreAs} onChange={setScoreAs}
            options={[{ value: 'value', label: s.scoreAsValue }, { value: 'score', label: s.scoreAsScore }]} />
        </div>
      </section>

      <section className="section card" id="grafieken" aria-labelledby="grafieken-kop">
        <h2 id="grafieken-kop" className="card-title">{s.charts}</h2>
        <div className="row">
          <Segmented<Defaults['axis']> label={s.axis} value={d.axis} onChange={set('axis')}
            options={[{ value: 'zero', label: s.axisZero }, { value: 'values', label: s.axisValues }]} />
        </div>
        <p className="muted small">{s.axisHelp}</p>
        <fieldset className="settings-fields">
          <legend>{s.inCharts}</legend>
          <Check name="reference">{t.dash.showReference}</Check>
          <Check name="measures">{t.dash.showMeasures}</Check>
          <Check name="outlook">{s.outlook}</Check>
          <Check name="stations">{s.stations}</Check>
          <Check name="years">{s.years}</Check>
        </fieldset>
      </section>

      <section className="section card" id="eenheden" aria-labelledby="eenheden-kop">
        <h2 id="eenheden-kop" className="card-title">{s.units}</h2>
        <div className="row">
          <Segmented<Defaults['temperature']> label={s.temperature} value={d.temperature} onChange={set('temperature')}
            options={[{ value: 'C', label: '°C' }, { value: 'F', label: '°F' }]} />
          <Segmented<Defaults['rain']> label={s.rain} value={d.rain} onChange={set('rain')}
            options={[{ value: 'mm', label: 'mm' }, { value: 'inch', label: 'inch' }]} />
          <Select<Defaults['wind']> label={s.wind} value={d.wind} onChange={set('wind')}
            options={(['kmh', 'ms', 'bft', 'mph'] as const).map((value) => ({ value, label: s.windUnits[value] }))} />
        </div>
        <p className="muted small">{s.unitsHelp}</p>
        <div className="row">
          <Segmented<Defaults['groundwater']> label={s.groundwater} value={d.groundwater} onChange={set('groundwater')}
            options={[{ value: 'depth', label: s.groundwaterDepth }, { value: 'level', label: s.groundwaterLevel }]} />
        </div>
        <p className="muted small">{s.groundwaterHelp}</p>
      </section>

      <section className="section card" id="kaarten" aria-labelledby="kaarten-kop">
        <h2 id="kaarten-kop" className="card-title">{s.mapsTitle}</h2>
        <div className="row">
          <Segmented<Defaults['basemap']> label={s.basemap} value={d.basemap} onChange={set('basemap')}
            options={[{ value: 'map', label: s.basemapMap }, { value: 'photo', label: s.basemapPhoto }]} />
        </div>
        <p className="muted small">{s.basemapHelp}</p>
        <fieldset className="settings-fields">
          <legend>{s.layersOn}</legend>
          <Check name="showWells">{t.dash.wellsLayer}</Check>
          <Check name="showObservations">{t.dash.observationsLayer}</Check>
          <Check name="showFires">{s.fires}</Check>
        </fieldset>
        <h3 className="settings-subtitle">{s.maps}</h3>
        <p className="muted small">{s.mapsLead}</p>
        <div className="settings-maps">
          <fieldset className="settings-fields">
            <legend>{s.show}</legend>
            <label className="check">
              <input type="checkbox" checked={style.cells} disabled={onlyOne('cells')} onChange={(e) => setMapStyle({ cells: e.target.checked })} />
              {s.cells}
            </label>
            <label className="check">
              <input type="checkbox" checked={style.points} disabled={onlyOne('points')} onChange={(e) => setMapStyle({ points: e.target.checked })} />
              {s.points}
            </label>
            {(onlyOne('cells') || onlyOne('points')) && <p className="muted small">{s.atLeastOne}</p>}
            <label className="field settings-range">
              <span>{s.fade(style.fade)}</span>
              <input type="range" min={0} max={100} step={5} value={style.fade} disabled={!style.cells}
                onChange={(e) => setMapStyle({ fade: Number(e.target.value) })} aria-valuetext={`${style.fade}%`} />
            </label>
            <p className="muted small">{style.cells ? s.fadeHelp : s.fadeOff}</p>
            <div><Button variant="ghost" onClick={() => setMapStyle(DEFAULT_MAP_STYLE)}>{s.reset}</Button></div>
          </fieldset>
          <figure className="settings-figure">
            <Preview style={style} label={s.preview(style.cells, style.points, style.fade)} />
            <figcaption className="muted small">{s.previewCaption}</figcaption>
          </figure>
        </div>
      </section>

      <section className="section card" id="leesbaarheid" aria-labelledby="leesbaarheid-kop">
        <h2 id="leesbaarheid-kop" className="card-title">{s.reading}</h2>
        <div className="row">
          <Segmented<Defaults['text']> label={s.textSize} value={d.text} onChange={set('text')}
            options={(['normal', 'large', 'larger'] as const).map((value) => ({ value, label: s.textSizes[value] }))} />
          <Segmented<Defaults['motion']> label={s.motion} value={d.motion} onChange={set('motion')}
            options={[{ value: 'system', label: s.motionSystem }, { value: 'reduce', label: s.motionReduce }]} />
        </div>
        <fieldset className="settings-fields">
          <legend className="visually-hidden">{s.details}</legend>
          <Check name="details">{s.details}</Check>
          <p className="muted small">{s.detailsHelp}</p>
        </fieldset>
      </section>

      <ScoreSettings />

      <div className="section row">
        <Button variant="ghost" aria-expanded={advanced} aria-controls="geavanceerd" onClick={() => setAdvanced((open) => !open)}>
          {s.advanced}
        </Button>
        <Button variant="ghost" onClick={() => { resetDefaults(); setMapStyle(DEFAULT_MAP_STYLE); }}>{s.resetAll}</Button>
      </div>
      {advanced && <Advanced />}
    </div>
  );
}
