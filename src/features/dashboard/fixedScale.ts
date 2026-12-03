// Een vaste kleurschaal voor de omgevingskaart: één keer bepaald uit de eerste gegevens voor een sleutel
// (gebied, meetwaarde, moment en modeltijd), en daarna gelijk bij inzoomen en schuiven, ook als het fijnere
// raster andere uitersten heeft. Een nieuwe sleutel (andere meetwaarde, ander moment, nieuwere gegevens)
// bepaalt de schaal opnieuw.
import { useRef } from 'react';

export type FixedScale = {
  min: number;
  max: number;
  /** Zijn er nu waarden die buiten de vaste schaal vallen (dan krijgen ze de kleur van het uiteinde)? */
  below: boolean;
  above: boolean;
};

export function useFixedScale(key: string, values: readonly (number | null)[] | null): FixedScale | null {
  const fixed = useRef<{ key: string; min: number; max: number } | null>(null);
  const known = (values ?? []).filter((v): v is number => v !== null && Number.isFinite(v));
  // Alleen bepalen bij een nieuwe sleutel; zonder waarden (nog aan het laden) blijft de oude staan.
  if (key && known.length && fixed.current?.key !== key) {
    fixed.current = { key, min: Math.min(...known), max: Math.max(...known) };
  }
  if (!key || fixed.current?.key !== key) return null;
  const { min, max } = fixed.current;
  return { min, max, below: known.some((v) => v < min), above: known.some((v) => v > max) };
}

/** Plaats van een waarde op de schaal, 0 t/m 1 (buiten de schaal: het uiteinde). */
export function position(value: number, { min, max }: { min: number; max: number }) {
  return max === min ? 0.5 : Math.max(0, Math.min(1, (value - min) / (max - min)));
}
