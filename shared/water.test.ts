// Oppervlaktewater: meetpunt kiezen en het antwoord van Rijkswaterstaat lezen (shared/water.ts). Geen live-calls: een
// ingekort echt antwoord van Hoek van Holland (6-12-2026) in worker/sources/__fixtures__/rws-laatste.json.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Polygon } from './geo';
import { latestReadings, latestRequest, nearestWaterPoints, type WaterPoint } from './water';

const ANSWER = JSON.parse(readFileSync('worker/sources/__fixtures__/rws-laatste.json', 'utf8'));
const HOEK: WaterPoint = {
  code: 'hoekvanholland', name: 'Hoek van Holland', lat: 51.9769, lon: 4.11983,
  measures: { T: { apparatus: '10298', unit: 'oC' }, WATHTE: { apparatus: '10042', unit: 'cm' } },
};
const NOW = Date.parse('2026-12-06T21:05:00Z');

describe('meetpunt kiezen', () => {
  const square = (lat: number, lon: number): Polygon[] => [[[[lon, lat], [lon + 0.01, lat], [lon + 0.01, lat + 0.01], [lon, lat + 0.01], [lon, lat]]]];
  const MARKER: WaterPoint = { code: 'mm', name: 'Markermeer', lat: 52.53, lon: 5.23, measures: { T: { apparatus: '1', unit: 'oC' }, TROEBHD: { apparatus: '1', unit: 'NTU' } } };

  it('per grootheid het dichtstbijzijnde punt binnen 10 km, met de afstand', () => {
    const near = nearestWaterPoints([HOEK, MARKER], square(51.97, 4.15));
    expect(near.T?.point.code).toBe('hoekvanholland');
    expect(near.T!.km).toBeGreaterThan(1);
    expect(near.T!.km).toBeLessThan(3);
    expect(near.WATHTE?.point.code).toBe('hoekvanholland');
    // Troebelheid meet alleen het Markermeer, en dat is te ver weg.
    expect(near.TROEBHD).toBeUndefined();
  });

  it('niets in de buurt: geen meetpunt', () => {
    expect(nearestWaterPoints([HOEK, MARKER], square(51.57, 5.27))).toEqual({});
  });
});

it('vraagt alleen de reeksen van de bekende apparaten', () => {
  expect(latestRequest(HOEK)).toEqual({
    LocatieLijst: [{ Code: 'hoekvanholland' }],
    AquoPlusWaarnemingMetadataLijst: [
      { AquoMetadata: { Compartiment: { Code: 'OW' }, Grootheid: { Code: 'T' }, MeetApparaat: { Code: '10298' } } },
      { AquoMetadata: { Compartiment: { Code: 'OW' }, Grootheid: { Code: 'WATHTE' }, MeetApparaat: { Code: '10042' } } },
    ],
  });
});

describe('laatste meting lezen', () => {
  it('per grootheid de nieuwste meting, de ondiepste van meer diepten, in onze eenheden', () => {
    expect(latestReadings(ANSWER, HOEK, NOW)).toEqual([
      { measure: 'T', value: 8.1, unit: '°C', source: 'Rijkswaterstaat', observed_at: '2026-12-06T20:40:00.000Z', resolution_m: null, confidence_tier: 2, status: 'ok' },
      { measure: 'WATHTE', value: -75, unit: 'cm NAP', source: 'Rijkswaterstaat', observed_at: '2026-12-06T20:40:00.000Z', resolution_m: null, confidence_tier: 2, status: 'ok' },
    ]);
  });

  it('een reeks die stil ligt telt niet: na een week niets meer', () => {
    expect(latestReadings(ANSWER, HOEK, NOW + 8 * 86_400_000)).toEqual([]);
  });

  it('ontbrekend, afgekeurd of onmogelijk', () => {
    const one = (value: number, code = '00') => ({ WaarnemingenLijst: [{
      Locatie: { Code: 'hoekvanholland' },
      AquoMetadata: { Grootheid: { Code: 'T' }, Eenheid: { Code: 'oC' }, MeetApparaat: { Code: '10298' }, ProcesType: 'meting' },
      MetingenLijst: [{ Tijdstip: '2026-12-06T21:00:00+01:00', Meetwaarde: { Waarde_Numeriek: value }, WaarnemingMetadata: { Kwaliteitswaardecode: code } }],
    }] });
    expect(latestReadings(one(-999999999), HOEK, NOW)).toEqual([]);
    expect(latestReadings(one(7, '99'), HOEK, NOW)).toEqual([]);
    expect(latestReadings(one(55), HOEK, NOW)[0].status).toBe('suspect');
  });
});
