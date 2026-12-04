// Afgeleide bodemwaarden uit de SoilGrids-schatting: textuurklasse en C/N-verhouding. Deterministisch en zonder bron.

export type Texture =
  | 'sand' | 'loamySand' | 'sandyLoam' | 'loam' | 'siltLoam' | 'silt'
  | 'sandyClayLoam' | 'clayLoam' | 'siltyClayLoam' | 'sandyClay' | 'siltyClay' | 'clay';

/**
 * Textuurklasse volgens de textuurdriehoek van de USDA (dezelfde indeling als SoilGrids), uit de massaprocenten
 * zand (0,05–2 mm), silt (2–50 µm) en klei (< 2 µm). De drie worden eerst op 100 % gezet, want een modelschatting
 * telt zelden precies op.
 */
export function textureClass(sand: number | null, silt: number | null, clay: number | null): Texture | null {
  if (sand === null || silt === null || clay === null) return null;
  const total = sand + silt + clay;
  if (!(total > 0) || sand < 0 || silt < 0 || clay < 0) return null;
  const S = (sand / total) * 100;
  const Si = (silt / total) * 100;
  const C = (clay / total) * 100;
  if (Si + 1.5 * C < 15) return 'sand';
  if (Si + 2 * C < 30) return 'loamySand';
  if (C >= 40) return S > 45 ? 'sandyClay' : Si >= 40 ? 'siltyClay' : 'clay';
  if (C >= 35 && S > 45) return 'sandyClay';
  if (C >= 27) return S > 45 ? 'sandyClayLoam' : S > 20 ? 'clayLoam' : 'siltyClayLoam';
  if (C >= 20 && Si < 28 && S > 45) return 'sandyClayLoam';
  if (Si >= 80 && C < 12) return 'silt';
  if (Si >= 50) return 'siltLoam';
  if (C >= 7 && Si >= 28 && S <= 52) return 'loam';
  return 'sandyLoam';
}

/** Koolstof gedeeld door stikstof (beide in g/kg). Hoog (> 25) = traag afbreekbaar strooisel; laag = stikstofrijk. */
export function carbonNitrogen(soc: number | null, nitrogen: number | null): number | null {
  if (soc === null || nitrogen === null || !(nitrogen > 0) || soc < 0) return null;
  return soc / nitrogen;
}
