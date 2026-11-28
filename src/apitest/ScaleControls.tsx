// Instellingen per kaart, bewaard in de browser.
import { useState } from 'react';
import type { PALETTES } from './palette';
import { DEFAULTS, type Settings } from './scale';

const NAMES: Partial<Record<keyof typeof PALETTES, string>> = {
  temperature: 'Temperatuur (blauw → rood)', rain: 'Neerslag (doorzichtig → blauw)', water: 'Water (wit → blauw)',
  humidity: 'Vocht (bruin → blauw)', elevation: 'Hoogte (groen → bruin)', ph: 'pH (rood → blauw)',
  organic: 'Bodem (licht → donkerbruin)', pm10: 'Luchtkwaliteit (groen → paars)', wind: 'Wind (wit → paars)',
  neutral: 'Neutraal (wit → paars)', area: 'Groen (licht → donker)',
};

const memory = new Map<string, Settings>(); // als de browser opslag weigert
export function readSettings(key: string, fallback: Settings = DEFAULTS): Settings {
  try {
    const stored = localStorage.getItem(`schaal2:${key}`);
    if (stored) return { ...fallback, ...JSON.parse(stored) };
  } catch { /* geblokkeerd of beschadigd: gebruik het geheugen */ }
  return memory.get(key) ?? fallback;
}

export function writeSettings(key: string, next: Settings) {
  memory.set(key, next);
  try { localStorage.setItem(`schaal2:${key}`, JSON.stringify(next)); } catch { /* zie boven */ }
}

export function useSettings(key: string, fallback?: Settings) {
  const [, redraw] = useState(0);
  const settings = readSettings(key, fallback);
  const save = (next: Settings) => {
    writeSettings(key, next);
    redraw((n) => n + 1);
  };
  return [settings, save] as const;
}

export default function ScaleControls({ settings, save, onAuto, opacity, defaults = DEFAULTS, smooth = false }: {
  settings: Settings; save: (s: Settings) => void; onAuto: () => void; opacity: number; defaults?: Settings;
  /** Alleen voor kaarten uit losse meetpunten. */
  smooth?: boolean;
}) {
  const set = (change: Partial<Settings>) => save({ ...settings, ...change });
  const number = (text: string) => (text === '' || !Number.isFinite(+text) ? undefined : +text);
  // `key` zorgt dat het veld de nieuwe waarde toont na Auto of Standaard.
  const field = (label: string, name: 'lo' | 'hi' | 'minSpan', change?: Partial<Settings>) => (
    <label>{label} <input key={`${name}:${settings[name]}`} type="number" step="any" placeholder="auto" defaultValue={settings[name] ?? ''}
      onBlur={(e) => { const v = number(e.target.value); if (v !== settings[name]) set({ ...change, [name]: v }); }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
  );
  return (
    <div className="row scalecontrols">
      <button className="go" onClick={onAuto}>Auto</button>
      <label>Kleuren <select value={settings.palette ?? ''} onChange={(e) => set({ palette: (e.target.value || undefined) as Settings['palette'] })}>
        <option value="">Passend bij gegeven</option>
        {Object.entries(NAMES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
      </select></label>
      <label>Manier <select value={settings.mode} onChange={(e) => set({ mode: e.target.value as Settings['mode'] })}>
        <option value="spread">Contrast (standaard)</option>
        <option value="fixed">Vaste kleur per waarde</option>
      </select></label>
      {field('Van', 'lo', { mode: 'spread' })}
      {field('Tot', 'hi', { mode: 'spread' })}
      {field('Minimale breedte', 'minSpan')}
      <label>Dekking <input type="range" min="0.1" max="1" step="0.05" value={settings.opacity ?? opacity}
        onChange={(e) => set({ opacity: +e.target.value })} /></label>
      {smooth && (
        <label>Overgang <input type="range" aria-label="Overgang tussen meetpunten" min="0" max="4" step="0.1"
          value={settings.smooth ?? 1} onChange={(e) => set({ smooth: +e.target.value })} />
          {' '}{Math.round((settings.smooth ?? 1) * 100)}%</label>
      )}
      <button onClick={() => save(defaults)}>Standaard</button>
    </div>
  );
}
