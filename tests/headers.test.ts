// De beveiligingsheaders van de website (public/_headers, docs/decisions/026-zero-trust.md).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const headers = readFileSync('public/_headers', 'utf8');
const csp = Object.fromEntries(
  /Content-Security-Policy: (.+)/.exec(headers)![1].split(';').map((part) => {
    const [name, ...values] = part.trim().split(/\s+/);
    return [name, values];
  }),
) as Record<string, string[]>;

/** Hosts die in de datalaag alleen als link of bronvermelding staan, niet als aanvraag. */
const LINKS_ONLY = new Set([
  'basisregistratieondergrond.nl', 'dataspace.copernicus.eu', 'doi.org', 'open-meteo.com', 'soilgrids.org',
  'www.gbif.org', 'www.luchtmeetnet.nl', 'www.openstreetmap.org', 'www.pdok.nl', 'waterinfo.rws.nl',
  'www.broloket.nl', 'www.ndvh.nl', 'www.bij12.nl', 'esa-worldcover.org', 'www.rivm.nl', 'www.protectedplanet.net', 'waterdata.usgs.gov',
  // Tegels van een kaartlaag vallen onder img-src (https:), niet onder connect-src.
  'wmts.terrascope.be', 'tiles.globalforestwatch.org', 'www.globalforestwatch.org',
  // Via onze Worker (sleutel), dus niet vanuit de browser.
  'openaq.org', 'firms.modaps.eosdis.nasa.gov',
]);

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
}

describe('beveiligingsheaders van de website', () => {
  it('alleen scripts van deze site, niet in een frame, geen plugins', () => {
    expect(csp['script-src']).toEqual(["'self'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['base-uri']).toEqual(["'self'"]);
    for (const header of ['X-Content-Type-Options: nosniff', 'X-Frame-Options: DENY', 'Strict-Transport-Security:', 'Referrer-Policy:']) {
      expect(headers).toContain(header);
    }
  });

  it('geen inline scripts in de pagina’s (anders blokkeert de CSP ze)', () => {
    for (const page of ['index.html', 'developers/api-test.html']) {
      const html = readFileSync(page, 'utf8');
      expect([...html.matchAll(/<script\b([^>]*)>/g)].every(([, attrs]) => /\bsrc=/.test(attrs))).toBe(true);
    }
  });

  it('elke bron die de browser aanroept staat in connect-src', () => {
    const allowed = (host: string) => csp['connect-src'].some((source) => {
      const pattern = source.replace(/^https:\/\//, '');
      return pattern.startsWith('*.') ? host.endsWith(pattern.slice(1)) : pattern === host;
    });
    // Ook de kaartlagen: een klik vraagt de bron om informatie over dat punt (GetFeatureInfo).
    const hosts = new Set([...files('src/data'), 'src/features/map/overlays.ts'].flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/https:\/\/([a-zA-Z0-9.-]+)/g)].map((m) => m[1])));
    const missing = [...hosts].filter((h) => !LINKS_ONLY.has(h) && !allowed(h));
    expect(missing).toEqual([]);
    // Realtime van Supabase loopt over een websocket.
    expect(csp['connect-src'].some((s) => s.startsWith('wss://') && s.endsWith('.supabase.co'))).toBe(true);
  });
});
