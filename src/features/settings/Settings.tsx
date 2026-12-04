// Instellingen: taal, weergave en hoe omgevingskaarten getekend worden. Alles in de eigen browser bewaard.
import { useId } from 'react';
import { useMessages, usePreferences, type Theme } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { DEFAULT_MAP_STYLE, mapStyle, setMapStyle, type MapStyle } from '../../data/local';
import { Button, Segmented } from '../../ui/components';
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

export default function Settings() {
  const t = useMessages();
  const s = t.settings;
  const { lang, setLang, theme, setTheme } = usePreferences();
  const style = mapStyle.use();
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
        </div>
      </section>

      <section className="section card" id="kaarten" aria-labelledby="kaarten-kop">
        <h2 id="kaarten-kop" className="card-title">{s.maps}</h2>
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
    </div>
  );
}
