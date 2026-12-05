import type * as nl from './relations.nl';
import { lowerFirst } from './case';

export const relations: typeof nl.relations = {
  title: 'What plays a part',
  helps: (causes) => `Helps: ${causes}`,
  week: 'Coming week',
  pill: { better: 'Probably better', worse: 'Worse first' },
  causes: {
    waterBalance: { up: 'a higher precipitation surplus', down: 'a lower precipitation surplus' },
    precipitation: { up: 'more precipitation', down: 'less precipitation' },
    evaporation: { up: 'more evaporation', down: 'less evaporation' },
    soilMoisture: { up: 'a wetter topsoil', down: 'a drier topsoil' },
    droughtDeficit: { up: 'a larger precipitation deficit', down: 'a smaller precipitation deficit' },
    temperature: { up: 'warmer weather', down: 'cooler weather' },
    maxTemperature: { up: 'higher daytime temperatures', down: 'lower daytime temperatures' },
    humidity: { up: 'more humid air', down: 'drier air' },
    wind: { up: 'more wind', down: 'less wind' },
  },
  definition: 'Formula',
  shift: {
    muchHigher: 'much higher than usual', higher: 'higher than usual', usual: 'as usual',
    lower: 'lower than usual', muchLower: 'much lower than usual',
  },
  shiftRecent: {
    muchHigher: 'much higher than in the past days', higher: 'higher than in the past days', usual: 'as in the past days',
    lower: 'lower than in the past days', muchLower: 'much lower than in the past days',
  },
  effect: { helps: 'Helps', worsens: 'Works against it', none: '' },
  tableTitle: 'All relationships',
  cause: 'Cause',
  effectColumn: 'Effect',
  more: (cause, effect, move) => `More ${lowerFirst(cause)}: ${lowerFirst(effect)} ${move}`,
  move: { up: 'rises', down: 'falls' },
  moveOf: { groundwater: { up: 'sinks (deeper)', down: 'comes up' } },
  here: 'Here',
  next: 'Coming week',
  strength: { strong: 'Strong', moderate: 'Moderate', weak: 'Weak', none: 'Not visible' },
  against: 'Reversed',
};
