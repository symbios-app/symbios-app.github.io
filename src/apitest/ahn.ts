// Maaiveldhoogte op een punt via de AHN-WCS. Het antwoord is een piepkleine GeoTIFF
// (float32, deflate, "floating point predictor"); die lezen we zelf, zonder extra pakket.
import { cached, takeSlot } from './cache';

const WCS = 'https://service.pdok.nl/rws/ahn/wcs/v1_0';

export async function firstPixel(buffer: ArrayBuffer): Promise<number | null> {
  const view = new DataView(buffer);
  const le = view.getUint16(0) === 0x4949;
  if (view.getUint16(2, le) !== 42) throw new Error('Geen TIFF-antwoord');
  const ifd = view.getUint32(4, le);
  const tags = new Map<number, number>();
  const text = new Map<number, string>();
  for (let i = 0; i < view.getUint16(ifd, le); i++) {
    const at = ifd + 2 + i * 12;
    const tag = view.getUint16(at, le);
    const type = view.getUint16(at + 2, le);
    const length = view.getUint32(at + 4, le);
    tags.set(tag, type === 3 ? view.getUint16(at + 8, le) : view.getUint32(at + 8, le));
    if (type === 2) {
      const start = length > 4 ? view.getUint32(at + 8, le) : at + 8;
      text.set(tag, String.fromCharCode(...new Uint8Array(buffer, start, length - 1)));
    }
  }
  const width = tags.get(256)!;
  const offset = tags.get(273) ?? tags.get(324)!; // strip of tegel
  const size = tags.get(279) ?? tags.get(325)!;
  const rowWidth = tags.get(322) ?? width; // bij tegels is een rij zo breed als de tegel
  if (tags.get(258) !== 32 || tags.get(339) !== 3) throw new Error('Onverwacht TIFF-formaat (geen float32)');

  let bytes = new Uint8Array(buffer.slice(offset, offset + size));
  const compression = tags.get(259) ?? 1;
  if (compression === 8 || compression === 32946) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  } else if (compression !== 1) {
    throw new Error(`TIFF-compressie ${compression} niet ondersteund`);
  }

  let value: number;
  if (tags.get(317) === 3) {
    // Eerst de byteverschillen optellen; daarna staan de bytes per waarde verspreid, hoogste eerst.
    const row = bytes.slice(0, rowWidth * 4);
    for (let i = 1; i < row.length; i++) row[i] = (row[i] + row[i - 1]) & 255;
    value = new DataView(Uint8Array.of(row[0], row[rowWidth], row[2 * rowWidth], row[3 * rowWidth]).buffer).getFloat32(0, false);
  } else {
    value = new DataView(bytes.buffer, bytes.byteOffset).getFloat32(0, le);
  }
  const nodata = Number(text.get(42113));
  // AHN gebruikt een enorm getal voor "geen data" (water, gebouwen).
  if (!Number.isFinite(value) || Math.abs(value) > 1e5 || value === Math.fround(nodata)) return null;
  return +value.toFixed(2);
}

export function heightUrl(lat: number, lon: number) {
  const d = 0.000005; // ongeveer één beeldpunt van 0,5 m
  return `${WCS}?service=WCS&version=2.0.1&request=GetCoverage&coverageId=dtm_05m&format=image/tiff`
    + '&subsettingcrs=http://www.opengis.net/def/crs/EPSG/0/4326'
    + `&subset=x(${(lon - d).toFixed(6)},${(lon + d).toFixed(6)})&subset=y(${(lat - d).toFixed(6)},${(lat + d).toFixed(6)})`;
}

/** Hoogte in meter t.o.v. NAP, of null (water, bebouwing of buiten Nederland). */
export async function heightAt(lat: number, lon: number) {
  const { data } = await cached(`ahn:${lat.toFixed(5)},${lon.toFixed(5)}`, 30 * 24 * 3_600_000, async () => {
    takeSlot('pdok-ahn', 15);
    const response = await fetch(heightUrl(lat, lon));
    if (!response.ok) return null; // buiten de dekking geeft de server een foutmelding
    return firstPixel(await response.arrayBuffer());
  });
  return data;
}
