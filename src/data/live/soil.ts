// Bodemeigenschappen uit SoilGrids: een modelschatting op 250 m, geen meting. De dienst is soms traag of
// onbereikbaar; dan blijft de rest van de pagina gewoon werken.
import type { Area, SoilProfile } from '../types';
import { DAY, cached, getJson } from './http';

export function parseSoil(json: any): SoilProfile { // eslint-disable-line @typescript-eslint/no-explicit-any
  const read = (name: string) => {
    const layer = json.properties?.layers?.find((l: any) => l.name === name); // eslint-disable-line @typescript-eslint/no-explicit-any
    const value = layer?.depths?.[0]?.values?.mean;
    // SoilGrids levert gehele getallen met een deelfactor (pH 54 = 5,4).
    return value == null ? null : value / (layer.unit_measure?.d_factor || 1);
  };
  return { ph: read('phh2o'), cec: read('cec'), soc: read('soc') };
}

export function loadSoil(area: Area): Promise<SoilProfile> {
  const lat = area.centre.lat.toFixed(3);
  const lon = area.centre.lon.toFixed(3);
  return cached(`bodem:${lat},${lon}`, 180 * DAY, async () => parseSoil(await getJson('soilgrids',
    `https://rest.isric.org/soilgrids/v2.0/properties/query?lon=${lon}&lat=${lat}&property=phh2o&property=cec&property=soc&depth=0-5cm&value=mean`,
    { timeout: 30_000, retries: 0 })));
}
