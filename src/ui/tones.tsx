// Kleur en pictogram per onderwerp. De kleur volgt de meetwaarde (temperatuur is altijd oranje, water altijd
// blauw), nooit de volgorde op het scherm; de waarden staan in tokens.css (licht en donker).
import type { CSSProperties, ReactNode } from 'react';
import type { ThemeId, VariableId } from '../data/types';

export type Tone = 'life' | 'water' | 'earth' | 'warm' | 'dry' | 'air' | 'bloom';

export const TONE_OF_VARIABLE: Record<VariableId, Tone> = {
  observations: 'bloom',
  speciesCount: 'life',
  groundwater: 'water',
  waterBalance: 'water',
  soilMoisture: 'water',
  deepSoilMoisture: 'water',
  riverDischarge: 'water',
  precipitation: 'water',
  humidity: 'water',
  soilTemperature: 'earth',
  temperature: 'warm',
  maxTemperature: 'warm',
  minTemperature: 'warm',
  sunshine: 'warm',
  droughtDeficit: 'dry',
  evaporation: 'dry',
  fireRisk: 'dry',
  fires: 'dry',
  wind: 'air',
  ammonia: 'air',
  nitrogenDioxide: 'air',
  pm25: 'air',
  ndvi: 'life',
  ndmi: 'water',
};

export const TONE_OF_THEME: Record<ThemeId, Tone> = {
  biodiversity: 'life',
  water: 'water',
  soil: 'earth',
  climate: 'warm',
  air: 'air',
};

/** Kleur per tabblad van het dashboard: de thema's, en Soorten in de kleur van de waarnemingen. */
export const TONE_OF_TAB: Partial<Record<string, Tone>> = { ...TONE_OF_THEME, species: 'bloom' };

/** Zet de kleur als CSS-variabelen op een element; alles erbinnen (lijn, vlak, pictogram) neemt hem over. */
export const toneStyle = (tone: Tone): CSSProperties => ({ '--tone': `var(--tone-${tone})`, '--chip': `var(--chip-${tone})` } as CSSProperties);

/** Lijnpictogrammen in de stijl van SF Symbols (24 × 24, afgeronde lijnen). */
const GLYPHS: Record<string, ReactNode> = {
  life: <><path d="M5 19c0-8 5-13 14-14-.5 9-5.5 14-13 14H5Z" /><path d="M5 19c3-4 6-6.5 9.5-8" /></>,
  water: <path d="M12 3.5c3.6 4.3 6 7.6 6 10.7a6 6 0 0 1-12 0c0-3.1 2.4-6.4 6-10.7Z" />,
  earth: <><path d="m12 4 8.5 4.5L12 13 3.5 8.5 12 4Z" /><path d="m3.5 12.5 8.5 4.5 8.5-4.5" /><path d="m3.5 16.5 8.5 4.5 8.5-4.5" /></>,
  warm: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" /></>,
  dry: <><path d="M12 3v11.5" /><circle cx="12" cy="17.5" r="3.5" /><path d="M9.5 6h5M9.5 9h5" /></>,
  bloom: <><path d="M7 4.5c-.3 4.6 1.6 7.5 5 7.5s5.3-2.9 5-7.5l-2.6 2.1L12 3.5 9.6 6.6 7 4.5Z" /><path d="M12 12v8.5" /><path d="M12 17.8c-2.3 0-4.1-1-5.2-2.9" /><path d="M12 16.3c2-.1 3.5-.9 4.5-2.4" /></>,
  air: <><path d="M3 9h11.5a3 3 0 1 0-3-3" /><path d="M3 13h15.5a3 3 0 1 1-3 3" /><path d="M3 17h7" /></>,
  score: <><path d="M4.5 16.5a7.5 7.5 0 1 1 15 0" /><path d="m12 16.5 3.5-5" /><circle cx="12" cy="16.5" r="1.2" /></>,
  manage: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 9.5h16M8.5 3v4M15.5 3v4" /><path d="m9 14.5 2 2 4-4" /></>,
  map: <><path d="M9 4 3.5 6.2v13.6L9 17.6l6 2.2 5.5-2.2V4L15 6.2 9 4Z" /><path d="M9 4v13.6M15 6.2v13.6" /></>,
};

/**
 * Een gekleurd vierkantje met een witte tekening, zoals de pictogrammen in Instellingen op iOS.
 * `tone` null: neutraal grijs, voor iets zonder onderwerp (zoals een kaartbron); geef dan een `glyph` mee.
 */
export function ToneChip({ tone, glyph = tone ?? 'map', size = 'm' }: { tone: Tone | null; glyph?: keyof typeof GLYPHS | Tone; size?: 's' | 'm' | 'l' }) {
  return (
    <span className={`chip chip-${size}${tone ? '' : ' chip-neutral'}`} style={tone ? toneStyle(tone) : undefined} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        {GLYPHS[glyph]}
      </svg>
    </span>
  );
}
