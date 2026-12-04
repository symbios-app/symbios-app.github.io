// Bodemeigenschappen uit SoilGrids: een modelschatting op 250 m, geen meting. Eén aanvraag levert alle eigenschappen op
// zes diepten tot 2 m. De dienst is soms traag of onbereikbaar; dan blijft de rest van de pagina gewoon werken.
import type { Area, SoilLayer, SoilProfile, SoilValues } from '../types';
import { DAY, cached, getJson } from './http';

/** SoilGrids-naam → onze naam. Na de deelfactor zijn de eenheden: pH, cmol(c)/kg, g/kg, %, kg/dm³, g/kg, vol%, kg/m³. */
const PROPERTIES: Record<string, keyof SoilValues> = {
  phh2o: 'ph', cec: 'cec', soc: 'soc', clay: 'clay', silt: 'silt', sand: 'sand', bdod: 'density', nitrogen: 'nitrogen', cfvo: 'gravel', ocd: 'carbonDensity',
};
const DEPTHS = ['0-5cm', '5-15cm', '15-30cm', '30-60cm', '60-100cm', '100-200cm'];

export function parseSoil(json: any): SoilProfile { // eslint-disable-line @typescript-eslint/no-explicit-any
  const layers: SoilLayer[] = DEPTHS.map((label) => {
    const [top, bottom] = label.replace('cm', '').split('-').map(Number);
    const layer = { top, bottom } as SoilLayer;
    for (const ours of Object.values(PROPERTIES)) layer[ours] = null;
    return layer;
  });
  for (const property of json.properties?.layers ?? []) {
    const ours = PROPERTIES[property.name];
    if (!ours) continue;
    // SoilGrids levert gehele getallen met een deelfactor (pH 54 = 5,4).
    const factor = property.unit_measure?.d_factor || 1;
    (property.depths ?? []).forEach((depth: any, i: number) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const at = depth.label ? DEPTHS.indexOf(depth.label) : i;
      const value = depth.values?.mean;
      if (at >= 0 && value != null) layers[at][ours] = value / factor;
    });
  }
  // Lagen zonder enige waarde (water, bebouwing, buiten het model) vallen weg.
  return { layers: layers.filter((l) => Object.keys(PROPERTIES).some((k) => l[PROPERTIES[k]] !== null)) };
}

export function loadSoil(area: Area): Promise<SoilProfile> {
  const lat = area.centre.lat.toFixed(3);
  const lon = area.centre.lon.toFixed(3);
  const query = [
    ...Object.keys(PROPERTIES).map((p) => `property=${p}`),
    ...DEPTHS.map((d) => `depth=${d}`),
  ].join('&');
  return cached(`bodemprofiel:${lat},${lon}`, 180 * DAY, async () => parseSoil(await getJson('soilgrids',
    `https://rest.isric.org/soilgrids/v2.0/properties/query?lon=${lon}&lat=${lat}&${query}&value=mean`,
    { timeout: 30_000, retries: 0 })));
}
