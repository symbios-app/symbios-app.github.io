// Verbanden tussen meetwaarden: wat helpt en wat de komende week doet, kort.
import { lowerFirst } from './case';

type Pair = { up: string; down: string };

export const relations = {
  title: 'Wat speelt mee',
  /** "Helpt: meer wind, minder neerslag" */
  helps: (causes: string) => `Helpt: ${causes}`,
  pill: { better: 'Waarschijnlijk beter', worse: 'Waarschijnlijk slechter' },
  /** "Nu 24,0 % → komende week ≈ 22,1 % (gewoonlijk 30,2 %)" */
  now: 'Nu',
  scoreNow: 'Score nu',
  usual: 'gewoonlijk',
  limit: 'grens',
  next: { day: 'Komende dag', week: 'Komende week', month: 'Komende maand', year: 'Komend jaar' },
  /** "Minder neerslag, meer verdamping dan afgelopen week" */
  than: { day: 'dan de laatste dag', week: 'dan afgelopen week', month: 'dan afgelopen maand', year: 'dan afgelopen jaar' },
  weekMove: { up: 'Hoger dan afgelopen week', down: 'Lager dan afgelopen week', same: 'Als afgelopen week' },
  /** Wat de oorzaak moet doen. */
  causes: {
    waterBalance: { up: 'een hoger neerslagoverschot', down: 'een lager neerslagoverschot' },
    precipitation: { up: 'meer neerslag', down: 'minder neerslag' },
    evaporation: { up: 'meer verdamping', down: 'minder verdamping' },
    soilMoisture: { up: 'een nattere bovengrond', down: 'een drogere bovengrond' },
    droughtDeficit: { up: 'een groter neerslagtekort', down: 'een kleiner neerslagtekort' },
    temperature: { up: 'warmer weer', down: 'koeler weer' },
    maxTemperature: { up: 'hogere dagtemperaturen', down: 'lagere dagtemperaturen' },
    humidity: { up: 'vochtigere lucht', down: 'drogere lucht' },
    wind: { up: 'meer wind', down: 'minder wind' },
  } as Record<string, Pair>,
  definition: 'Rekenregel',
  effect: { helps: 'Helpt', worsens: 'Werkt tegen', none: '' },
  tableTitle: 'Alle verbanden',
  cause: 'Oorzaak',
  effectColumn: 'Gevolg',
  more: (cause: string, effect: string, move: string) => `Meer ${lowerFirst(cause)}: ${lowerFirst(effect)} ${move}`,
  move: { up: 'stijgt', down: 'daalt' },
  /** Grondwater staat in meter onder maaiveld: een groter getal is dieper. */
  moveOf: { groundwater: { up: 'zakt (dieper)', down: 'komt omhoog' } } as Record<string, Pair>,
  here: 'Hier',
  strength: { strong: 'Sterk', moderate: 'Matig', weak: 'Zwak', none: 'Niet te zien' },
  against: 'Andersom',
};
