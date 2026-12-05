// Wat de planten zeggen (shared/ellenberg.ts) en de omgezette tabel (public/data/ellenberg.json).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MOISTURE_CLASSES, REACTION_CLASSES, agrees, binomial, groundwaterClass, lookup, moistureClass, nutrientClass, phClass, plantIndicators,
  reactionClass, type EllenbergTable,
} from '../shared/ellenberg';
import { HEATH } from './fakeSources';

const table = (JSON.parse(readFileSync('public/data/ellenberg.json', 'utf8')) as { species: EllenbergTable }).species;

describe('Ellenberg-waarden', () => {
  it('heeft de tabel van Tichý e.a. 2023 met vocht, zuurgraad en voedselrijkdom', () => {
    expect(Object.keys(table).length).toBeGreaterThan(8000);
    expect(table['calluna vulgaris']).toEqual([5.6, 1.5, 1.4]);
    // Onverschillig (x) of onbekend: geen waarde.
    expect(table['urtica dioica']).toEqual([null, 6.9, 8.5]);
  });

  it('koppelt GBIF-namen op soort, ook via een groep', () => {
    expect(binomial('Calluna vulgaris (L.) Hull')).toBe('calluna vulgaris');
    expect(binomial('Quercus × rosacea Bechst.')).toBe('quercus rosacea');
    expect(binomial('Plantae')).toBeNull();
    expect(lookup(table, 'molinia caerulea')).toEqual(table['molinia caerulea aggr.']);
  });

  it('middelt over de soorten en zegt niets bij te weinig soorten', () => {
    const heath = plantIndicators(table, HEATH);
    expect(heath.total).toBe(HEATH.length);
    expect(reactionClass(heath.reaction!.mean)).toBe('veryAcid');
    expect(nutrientClass(heath.nutrients!.mean)).toBe('veryPoor');
    expect(plantIndicators(table, HEATH.slice(0, 5)).reaction).toBeNull();
  });

  it('zet planten en metingen in ruwe klassen naast elkaar', () => {
    expect([moistureClass(3), moistureClass(5), moistureClass(7), moistureClass(9)]).toEqual(['dry', 'moist', 'damp', 'wet']);
    expect([groundwaterClass(2), groundwaterClass(1), groundwaterClass(0.6), groundwaterClass(0.2)]).toEqual(['dry', 'moist', 'damp', 'wet']);
    expect([phClass(4), phClass(5), phClass(6), phClass(7), phClass(8)]).toEqual([...REACTION_CLASSES]);
    expect(agrees(REACTION_CLASSES, 'veryAcid', 'acid')).toBe(true);
    expect(agrees(REACTION_CLASSES, 'veryAcid', 'neutral')).toBe(false);
    expect(agrees(MOISTURE_CLASSES, 'wet', 'dry')).toBe(false);
  });
});
