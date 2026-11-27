// Echte SoilGrids-waarden voor het beeld: de kaartserver maakt een plaatje waarin de roodwaarde van
// elk beeldpunt de klasse aangeeft, en dat lezen we uit. Kost geen REST-quota. Via POST, omdat de
// stijlbeschrijving te lang is voor een URL.
import { useEffect, useState, type MutableRefObject } from 'react';
import L from 'leaflet';
import { typicalRange } from './calc';

const CLASSES = 250;

/** Waarden in echte eenheden, rij 0 = noord; NaN waar geen bodemdata is. */
export async function soilRaster(
  bounds: L.LatLngBounds, layer: string, mapName: string, factor: number, maxValue: number, width: number, height: number,
) {
  // Hele kaarteenheden per klasse, zodat bijvoorbeeld pH exact wordt.
  const step = Math.max(1, Math.ceil((maxValue * factor) / CLASSES));
  const entry = (i: number, q: number) => `<ColorMapEntry color="#${i.toString(16).padStart(2, '0')}0000" quantity="${q}"/>`;
  const entries = Array.from({ length: CLASSES }, (_, i) => entry(i, i * step));
  const sld = `<StyledLayerDescriptor version="1.0.0" xmlns="http://www.opengis.net/sld"><NamedLayer><Name>${mapName}</Name><UserStyle><FeatureTypeStyle><Rule><RasterSymbolizer><ColorMap>${entries.join('')}${entry(CLASSES - 1, 30000)}</ColorMap></RasterSymbolizer></Rule></FeatureTypeStyle></UserStyle></NamedLayer></StyledLayerDescriptor>`;
  const sw = L.CRS.EPSG3857.project(bounds.getSouthWest());
  const ne = L.CRS.EPSG3857.project(bounds.getNorthEast());

  const response = await fetch(`https://maps.isric.org/mapserv?map=/map/${layer}.map`, {
    method: 'POST',
    body: new URLSearchParams({
      SERVICE: 'WMS', VERSION: '1.1.1', REQUEST: 'GetMap', LAYERS: mapName, STYLES: '', SRS: 'EPSG:3857',
      BBOX: [sw.x, sw.y, ne.x, ne.y].join(','), WIDTH: String(width), HEIGHT: String(height),
      FORMAT: 'image/png', TRANSPARENT: 'true', SLD_BODY: sld,
    }),
  });
  if (!response.ok) throw new Error(`Bodemkaartserver gaf HTTP ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  const { data } = ctx.getImageData(0, 0, width, height);
  return Float32Array.from({ length: width * height }, (_, p) => {
    const i = p * 4;
    if (data[i + 3] !== 255 || data[i + 1] !== 0 || data[i + 2] !== 0) return NaN;
    return (data[i] * step + (step - 1) / 2) / factor;
  });
}

/** Welke waarden staan er in beeld (voor de Auto-knop). */
export async function viewValues(map: L.Map, layer: string, mapName: string, maxValue: number, factor: number) {
  const range = typicalRange(await soilRaster(map.getBounds(), layer, mapName, factor, maxValue, 256, 256));
  if (!range) throw new Error('Geen bodemwaarden in beeld.');
  return range;
}

/** Bereik van de waarden in beeld; opnieuw gemeten na verschuiven of zoomen. */
export function useViewRange(
  map: MutableRefObject<L.Map | null>, layer: string, depth: string, maxValue: number, factor: number,
) {
  const [range, setRange] = useState<{ key: string; min: number; max: number } | null>(null);
  const key = `${layer}_${depth}_mean`;
  useEffect(() => {
    const m = map.current!;
    let timer: ReturnType<typeof setTimeout>;
    let current = true;
    const measure = () => {
      clearTimeout(timer);
      timer = setTimeout(() => viewValues(m, layer, key, maxValue, factor).then(
        (r) => current && setRange({ key, ...r }),
        () => current && setRange(null), // geen bodemdata in beeld: dan het standaardbereik
      ), 600);
    };
    measure();
    m.on('moveend', measure);
    return () => { current = false; clearTimeout(timer); m.off('moveend', measure); };
  }, [key]);
  return range?.key === key ? range : null;
}
