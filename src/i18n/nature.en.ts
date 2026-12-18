import type { nl } from './nl';

export const nature: typeof nl.nature = {
  title: 'Habitat types',
  habitatsTitle: 'Natura 2000 habitat types',
  habitatsWhole: (years) => `The whole site according to the habitat type map${years ? ` (fieldwork ${years})` : ''}.`,
  habitatsNear: 'Patches of the habitat type map in and around this spot (everything that touches its frame).',
  habitatsPartial: 'Only the first 3000 patches; choose a smaller area for everything.',
  habitatsNone: 'No habitat types are mapped here.',
  habitatsSource: 'Natura 2000 habitat type map, BIJ12 and provinces',
  type: 'Type',
  area: 'Area',
  qualityTitle: 'Quality',
  qualityInfo: 'As recorded by the province when mapping: well, moderately or poorly developed.',
  quality: ['good', 'moderate', 'poor', 'unknown'],
  landTitle: 'Land cover',
  landSource: 'ESA WorldCover 2021 (CC BY 4.0), counted within the boundary',
};

export const ask: typeof nl.ask = {
  title: 'What do you want to know?',
  drought: 'Is it drier here than usual?',
  fire: 'How high is the fire risk?',
  nitrogen: 'Is nature getting too much nitrogen?',
  species: 'Which species live here?',
  types: 'Which habitat types are here?',
  compare: 'How does this area compare to another?',
};

export const why: typeof nl.why = {
  biodiversity: 'How many species are reported and which habitat types are here. More reports can also mean that more people are looking.',
  water: 'Low groundwater dries out wet nature such as bogs, fens and wet heath. Lower than in earlier years is a warning sign.',
  soil: 'The soil decides which plants can grow. It changes slowly: use it to see what suits this place.',
  climate: 'Drought, heat and fire risk: see whether a period is exceptional and when there is a fire hazard.',
  air: 'Nitrogen from the air enriches the soil, so grasses and nettles crowd out rare plants. Above the limit for this place, that can happen.',
};
