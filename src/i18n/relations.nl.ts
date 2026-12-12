// Verbanden tussen meetwaarden: of een maatstaf beter wordt, en waardoor. Kort.
import { lowerFirst } from './case';

type Pair = { up: string; down: string };

export const relations = {
  title: 'Wat speelt mee',
  /** "Verbetert waarschijnlijk komende week, omdat er meer wind verwacht wordt." */
  verdict: {
    better: (when: string) => `Verbetert waarschijnlijk ${when}`,
    same: (when: string) => `Zal waarschijnlijk niet verbeteren ${when}`,
    worse: (when: string) => `Wordt waarschijnlijk slechter ${when}`,
  },
  because: 'omdat',
  /** Een oorzaak in dezelfde periode, ten opzichte van nu. Die komt uit een verwachting, en zo klinkt het ook. */
  changes: {
    waterBalance: { up: 'een groter neerslagoverschot verwacht wordt', down: 'een kleiner neerslagoverschot verwacht wordt' },
    precipitation: { up: 'er meer neerslag verwacht wordt', down: 'er minder neerslag verwacht wordt' },
    evaporation: { up: 'er meer verdamping verwacht wordt', down: 'er minder verdamping verwacht wordt' },
    soilMoisture: { up: 'de bovengrond naar verwachting natter wordt', down: 'de bovengrond naar verwachting droger wordt' },
    droughtDeficit: { up: 'het neerslagtekort naar verwachting groeit', down: 'het neerslagtekort naar verwachting kleiner wordt' },
    temperature: { up: 'het naar verwachting warmer wordt', down: 'het naar verwachting koeler wordt' },
    maxTemperature: { up: 'hogere dagtemperaturen verwacht worden', down: 'lagere dagtemperaturen verwacht worden' },
    humidity: { up: 'de lucht naar verwachting vochtiger wordt', down: 'de lucht naar verwachting droger wordt' },
    wind: { up: 'er meer wind verwacht wordt', down: 'er minder wind verwacht wordt' },
  } as Record<string, Pair>,
  /** Een oorzaak eerder, tegen gewoonlijk. */
  was: {
    waterBalance: { up: 'het neerslagoverschot groter was dan gewoonlijk', down: 'het neerslagoverschot kleiner was dan gewoonlijk' },
    precipitation: { up: 'er meer neerslag viel dan gewoonlijk', down: 'er minder neerslag viel dan gewoonlijk' },
    evaporation: { up: 'er meer verdampte dan gewoonlijk', down: 'er minder verdampte dan gewoonlijk' },
    soilMoisture: { up: 'de bovengrond natter was dan gewoonlijk', down: 'de bovengrond droger was dan gewoonlijk' },
    droughtDeficit: { up: 'het neerslagtekort groter was dan gewoonlijk', down: 'het neerslagtekort kleiner was dan gewoonlijk' },
    temperature: { up: 'het warmer was dan gewoonlijk', down: 'het koeler was dan gewoonlijk' },
    maxTemperature: { up: 'de dagtemperaturen hoger waren dan gewoonlijk', down: 'de dagtemperaturen lager waren dan gewoonlijk' },
    humidity: { up: 'de lucht vochtiger was dan gewoonlijk', down: 'de lucht droger was dan gewoonlijk' },
    wind: { up: 'het harder waaide dan gewoonlijk', down: 'het minder waaide dan gewoonlijk' },
  } as Record<string, Pair>,
  /** "(werkt hier na 2 weken door)" */
  after: { 7: 'werkt hier na 1 week door', 14: 'werkt hier na 2 weken door', 30: 'werkt hier na 1 maand door' } as Record<number, string>,
  /** "Nu 24,0 % → komende week ≈ 22,1 % (gewoonlijk 30,2 %)" */
  now: 'Nu',
  scoreNow: 'Score nu',
  usual: 'gewoonlijk',
  limit: 'grens',
  next: { day: 'Komende dag', week: 'Komende week', month: 'Komende maand', year: 'Komend jaar' },
  weekMove: { up: 'Hoger dan afgelopen week', down: 'Lager dan afgelopen week', same: 'Als afgelopen week' },
  definition: 'Rekenregel',
  effect: { helps: 'Helpt', worsens: 'Werkt tegen', none: '' },
  tableTitle: 'Alle verbanden',
  tableNote: 'Per week, zonder seizoen, getoetst op de gegevens van deze plek: met de eigen stand van nu erbij, en na 0, 1 of 2 weken of 1 maand.',
  cause: 'Oorzaak',
  effectColumn: 'Gevolg',
  more: (cause: string, effect: string, move: string) => `Meer ${lowerFirst(cause)}: ${lowerFirst(effect)} ${move}`,
  move: { up: 'stijgt', down: 'daalt' },
  /** Grondwater staat in meter onder maaiveld: een groter getal is dieper. */
  moveOf: { groundwater: { up: 'zakt (dieper)', down: 'komt omhoog' } } as Record<string, Pair>,
  here: 'Hier',
  /** "Matig, na 2 weken" */
  lag: { 0: 'direct', 7: 'na 1 week', 14: 'na 2 weken', 30: 'na 1 maand' } as Record<number, string>,
  strength: { strong: 'Sterk', moderate: 'Matig', weak: 'Zwak', none: 'Niet te zien' },
  against: 'Andersom',
  untested: 'Te weinig gegevens',
};
