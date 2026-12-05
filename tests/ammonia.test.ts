// Het kritische niveau voor ammoniak per plek (shared/ammonia.ts) en hoe de score het gebruikt.
import { describe, expect, it } from 'vitest';
import { ammoniaLevel, isLichen, isMoss } from '../shared/ammonia';
import { health } from '../shared/score';
import { addDays } from '../shared/dates';

describe('kritisch niveau ammoniak', () => {
  it('is 1 µg/m³ alleen waar korstmossen en mossen een groot deel zijn', () => {
    // Heide (Dwingelderveld): 98 korstmossen, 62 mossen, 464 vaatplanten = 26%.
    expect(ammoniaLevel({ lichens: 98, mosses: 62, vascular: 464, since: '2017-01-01' })).toMatchObject({ max: 1 });
    // Dierentuin (Artis): 11%; botanische tuin (Hortus Leiden): 19%; kinderboerderij: 7%.
    expect(ammoniaLevel({ lichens: 41, mosses: 19, vascular: 471, since: '2017-01-01' }).max).toBe(3);
    expect(ammoniaLevel({ lichens: 44, mosses: 8, vascular: 218, since: '2017-01-01' }).max).toBe(3);
    expect(ammoniaLevel({ lichens: 8, mosses: 1, vascular: 124, since: '2017-01-01' }).max).toBe(3);
    // Een groot aandeel bij weinig soorten zegt te weinig.
    expect(ammoniaLevel({ lichens: 6, mosses: 4, vascular: 5, since: '2017-01-01' }).max).toBe(3);
    // Zonder gegevens: hogere planten.
    expect(ammoniaLevel(null)).toEqual({ max: 3, basis: null, share: null });
  });

  it('herkent korstmossen en mossen', () => {
    expect(isLichen({ class: 'Lecanoromycetes' })).toBe(true);
    expect(isLichen({ class: 'Eurotiomycetes', order: 'Verrucariales' })).toBe(true);
    expect(isLichen({ class: 'Agaricomycetes' })).toBe(false);
    expect(isMoss({ phylum: 'Marchantiophyta' })).toBe(true);
    expect(isMoss({ phylum: 'Tracheophyta' })).toBe(false);
  });

  it('laat de score de grens van de plek gebruiken', () => {
    const until = '2026-11-30';
    const ammonia = Array.from({ length: 400 }, (_, i) => ({ observed_at: addDays(until, -i), value: 2 }));
    const standard = health({ ammonia }, until, { window: 'year' });
    const sensitive = health({ ammonia }, until, { window: 'year', references: { ammonia: 1 } });
    const part = (h: typeof standard) => h.indicators.find((i) => i.id === 'ammonia')!;
    expect(part(standard).reference).toBe(3);
    expect(part(sensitive).reference).toBe(1);
    expect(part(sensitive).score).toBeLessThan(part(standard).score);
  });
});
