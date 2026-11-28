// BGT (Basisregistratie Grootschalige Topografie) → bostype. Pure functie voor frontend, worker en app;
// later de bron voor het bostype in de drempelregels.

export type Bostype = 'loofbos' | 'naaldbos' | 'gemengd' | 'heide' | 'overig';

const MAP: Record<string, Bostype> = {
  'loofbos': 'loofbos',
  'naaldbos': 'naaldbos',
  'gemengd bos': 'gemengd',
  'heide': 'heide',
};

/** Op basis van `fysiek_voorkomen` van een begroeid terreindeel. Houtwal, struiken e.d. zijn geen bos. */
export function bgtNaarBostype(fysiekVoorkomen: string | null | undefined): Bostype {
  return MAP[(fysiekVoorkomen ?? '').trim().toLowerCase()] ?? 'overig';
}
