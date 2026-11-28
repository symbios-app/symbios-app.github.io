import { describe, expect, it } from 'vitest';
import { bgtNaarBostype } from './bgt';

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
