import { describe, expect, it } from 'vitest';
import { bgtNaarBostype, top10NaarBostype } from './bgt';

describe('bgtNaarBostype', () => {
  it.each([
    ['loofbos', 'loofbos'], ['naaldbos', 'naaldbos'], ['gemengd bos', 'gemengd'], ['heide', 'heide'],
    [' Gemengd Bos ', 'gemengd'],
  ])('%s → %s', (bgt, type) => expect(bgtNaarBostype(bgt)).toBe(type));

  it('noemt al het andere overig', () => {
    for (const value of ['houtwal', 'struiken', 'grasland overig', 'groenvoorziening', 'transitie', '', null, undefined]) {
      expect(bgtNaarBostype(value)).toBe('overig');
    }
  });
});

describe('top10NaarBostype', () => {
  it('herkent de TOP10NL-waarden', () => {
    expect(['bos: loofbos', 'bos: naaldbos', 'bos: gemengd bos', 'heide'].map(top10NaarBostype))
      .toEqual(['loofbos', 'naaldbos', 'gemengd', 'heide']);
    for (const value of ['bos: griend', 'grasland', 'akkerland', undefined]) expect(top10NaarBostype(value)).toBe('overig');
  });
});
