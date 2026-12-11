// Hoogte, helling en ligging van een gebied: één aanvraag bij de Elevation API van Open-Meteo (Copernicus DEM GLO-90)
// met hoogstens 100 punten, een jaar bewaard (het terrein verandert niet). Het rekenwerk staat in shared/terrain.ts.
import { gridCoordinates, terrainGrid, terrainOf, type Terrain } from '../../../shared/terrain';
import type { Area } from '../types';
import { DAY, cached, getJson } from './http';

export function loadTerrain(area: Area): Promise<Terrain | null> {
  return cached(`terrein1:${area.ref}`, 365 * DAY, async () => {
    const grid = terrainGrid(area.bbox);
    const points = gridCoordinates(grid);
    const json = await getJson<{ elevation?: (number | null)[] }>('openmeteo', `https://api.open-meteo.com/v1/elevation`
      + `?latitude=${points.map((p) => p.lat).join(',')}&longitude=${points.map((p) => p.lon).join(',')}`);
    return terrainOf(grid, json.elevation ?? [], area.polygons);
  });
}
