// Verbanden tussen meetwaarden: wat helpt en wat de komende week doet, kort.
import { lowerFirst } from './case';

type Pair = { up: string; down: string };

export const relations = {
  title: 'Wat speelt mee',
  /** "Helpt: meer wind, minder neerslag" */
  helps: (causes: string) => `Helpt: ${causes}`,
  /** "Komende week: wind hoger dan gewoonlijk" */
  week: 'Komende week',
  pill: { better: 'Waarschijnlijk beter', worse: 'Eerst slechter' },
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
  shift: {
    muchHigher: 'veel hoger dan gewoonlijk', higher: 'hoger dan gewoonlijk', usual: 'zoals gewoonlijk',
    lower: 'lager dan gewoonlijk', muchLower: 'veel lager dan gewoonlijk',
  },
  shiftRecent: {
    muchHigher: 'veel hoger dan de afgelopen dagen', higher: 'hoger dan de afgelopen dagen', usual: 'zoals de afgelopen dagen',
    lower: 'lager dan de afgelopen dagen', muchLower: 'veel lager dan de afgelopen dagen',
  },
  effect: { helps: 'Helpt', worsens: 'Werkt tegen', none: '' },
  tableTitle: 'Alle verbanden',
  cause: 'Oorzaak',
  effectColumn: 'Gevolg',
  more: (cause: string, effect: string, move: string) => `Meer ${lowerFirst(cause)}: ${lowerFirst(effect)} ${move}`,
  move: { up: 'stijgt', down: 'daalt' },
  /** Grondwater staat in meter onder maaiveld: een groter getal is dieper. */
  moveOf: { groundwater: { up: 'zakt (dieper)', down: 'komt omhoog' } } as Record<string, Pair>,
  here: 'Hier',
  next: 'Komende week',
  strength: { strong: 'Sterk', moderate: 'Matig', weak: 'Zwak', none: 'Niet te zien' },
  against: 'Andersom',
};
