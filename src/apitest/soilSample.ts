// Welke SoilGrids-waarden staan er in beeld? Vraagt de kaartserver om een plaatje waarin de
// roodwaarde van elk beeldpunt de klasse (0–39) aangeeft, en leest dat uit.
import L from 'leaflet';

// Meer klassen maakt de URL te lang voor de kaartserver (HTTP 414).
const CLASSES = 40;

async function sample(map: L.Map, layer: string, mapName: string, from: number, to: number, factor: number) {
  const step = ((to - from) * factor) / CLASSES;
  const entry = (i: number, q: number) => `<ColorMapEntry color="#${i.toString(16).padStart(2, '0')}0000" quantity="${Math.round(q)}"/>`;
  const entries = Array.from({ length: CLASSES }, (_, i) => entry(i, from * factor + i * step));
  const sld = `<StyledLayerDescriptor version="1.0.0" xmlns="http://www.opengis.net/sld"><NamedLayer><Name>${mapName}</Name><UserStyle><FeatureTypeStyle><Rule><RasterSymbolizer><ColorMap>${entries.join('')}${entry(CLASSES - 1, to * factor)}${entry(CLASSES - 1, 30000)}</ColorMap></RasterSymbolizer></Rule></FeatureTypeStyle></UserStyle></NamedLayer></StyledLayerDescriptor>`;
  const sw = L.CRS.EPSG3857.project(map.getBounds().getSouthWest());
  const ne = L.CRS.EPSG3857.project(map.getBounds().getNorthEast());
  const url = `https://maps.isric.org/mapserv?map=/map/${layer}.map&` + new URLSearchParams({
    SERVICE: 'WMS', VERSION: '1.1.1', REQUEST: 'GetMap', LAYERS: mapName, STYLES: '', SRS: 'EPSG:3857',
    BBOX: [sw.x, sw.y, ne.x, ne.y].join(','), WIDTH: '256', HEIGHT: '256', FORMAT: 'image/png', TRANSPARENT: 'true', SLD_BODY: sld,
  });

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Kaartserver gaf HTTP ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const values: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 255 && data[i + 1] === 0 && data[i + 2] === 0) values.push(from + ((data[i] + 0.5) * step) / factor);
  }
  if (!values.length) throw new Error('Geen bodemwaarden in beeld.');
  values.sort((a, b) => a - b);
  // De uiterste 2 % weglaten, zodat een paar uitschieters de schaal niet oprekken.
  return { min: values[Math.floor(values.length * 0.02)], max: values[Math.floor(values.length * 0.98)] };
}

/** Twee rondes: eerst grof over het hele bereik, daarna fijn binnen wat er gevonden is. */
export async function viewValues(map: L.Map, layer: string, mapName: string, from: number, to: number, factor: number) {
  const coarse = await sample(map, layer, mapName, from, to, factor);
  const margin = (to - from) / CLASSES;
  return sample(map, layer, mapName, Math.max(from, coarse.min - margin), coarse.max + margin, factor);
}
