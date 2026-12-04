// Verbanden tussen meetwaarden: wat helpt, hoe sterk het hier is, en wat de komende week doet.
import { lowerFirst } from './case';

type Pair = { up: string; down: string };

export const relations = {
  title: 'Wat speelt mee',
  lead: 'Wat een maatstaf beter of slechter maakt, getoetst op de gegevens van deze plek, met de weersverwachting voor de komende week.',
  noDriver: 'Geen oorzaak die in de gegevens van deze plek terug te zien is; de verwachting hieronder is daarom voorzichtig.',
  allGood: 'Alle maatstaven zijn nu in orde, en de verwachting voor de komende week verandert daar niets aan.',
  watch: 'Nu in orde, maar de komende week werkt het weer tegen.',
  helps: 'Wat helpt',
  works: 'Wat meespeelt',
  /** "Bodemvocht herstelt meestal door een hoger neerslagoverschot." */
  remedy: (effect: string, cause: string) => `${effect} wordt meestal beter door ${cause}.`,
  /** Wat de oorzaak moet doen, als zinsdeel na "door". */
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
  /** Waarom het verband er is, per oorzaak > gevolg. */
  why: {
    'waterBalance>soilMoisture': 'Valt er meer neerslag dan er verdampt, dan vult de bovengrond zich weer aan.',
    'precipitation>soilMoisture': 'Regen maakt de bovenste centimeters direct natter.',
    'evaporation>soilMoisture': 'Zon, wind en warmte trekken water uit de bovengrond.',
    'waterBalance>deepSoilMoisture': 'Een neerslagoverschot zakt langzaam door naar de wortelzone; dat duurt weken.',
    'soilMoisture>deepSoilMoisture': 'Water uit de bovengrond zakt door naar de diepere laag.',
    'waterBalance>groundwater': 'Een neerslagoverschot vult het grondwater aan, met weken tot maanden vertraging.',
    'droughtDeficit>groundwater': 'Een oplopend neerslagtekort laat het grondwater wegzakken.',
    'precipitation>droughtDeficit': 'Het tekort is verdamping min neerslag: regen maakt het kleiner.',
    'evaporation>droughtDeficit': 'Het tekort is verdamping min neerslag: meer verdamping maakt het groter.',
    'precipitation>waterBalance': 'Het overschot is neerslag min verdamping.',
    'evaporation>waterBalance': 'Het overschot is neerslag min verdamping.',
    'temperature>evaporation': 'Warmere lucht laat meer water verdampen.',
    'humidity>evaporation': 'Vochtige lucht neemt minder waterdamp op.',
    'wind>evaporation': 'Wind voert vochtige lucht af, zodat er meer verdampt.',
    'maxTemperature>fireRisk': 'Warmte droogt strooisel en dood hout uit (een van de invoerwaarden van de FWI).',
    'humidity>fireRisk': 'Droge lucht droogt strooisel uit (FWI).',
    'wind>fireRisk': 'Wind laat een vuur sneller lopen (FWI).',
    'precipitation>fireRisk': 'Regen maakt strooisel nat (FWI).',
    'temperature>soilTemperature': 'De bodem volgt de luchttemperatuur, wat trager en met minder uitschieters.',
    'wind>nitrogenDioxide': 'Wind verdunt uitlaatgassen; bij windstil weer hoopt stikstofdioxide zich op.',
    'wind>pm25': 'Wind verdunt fijnstof.',
    'precipitation>pm25': 'Regen spoelt fijnstof uit de lucht.',
    'wind>ammonia': 'Wind verdunt ammoniak.',
    'temperature>ammonia': 'Bij warm weer verdampt meer ammoniak uit mest en bodem.',
  } as Record<string, string>,
  definition: 'Rekenregel',
  /** De toets in de eigen gegevens. */
  evidence: {
    strong: (r: string, n: number) => `Hier sterk terug te zien (r = ${r}, ${n} maanden).`,
    moderate: (r: string, n: number) => `Hier duidelijk terug te zien (r = ${r}, ${n} maanden).`,
    weak: (r: string, n: number) => `Hier zwak terug te zien (r = ${r}, ${n} maanden).`,
    none: (n: number) => `In ${n} maanden van deze plek is dit verband niet terug te zien.`,
    against: (r: string) => `In de gegevens van deze plek wijst het de andere kant op (r = ${r}); neem dit met een korrel zout.`,
    missing: 'Te weinig maanden om het hier te toetsen.',
  },
  /** Verwachting van de oorzaak. */
  outlook: (days: number, value: string) => `Komende ${days} dagen: ${value}`,
  shift: {
    muchHigher: 'veel hoger dan gewoonlijk', higher: 'hoger dan gewoonlijk', usual: 'zoals gewoonlijk',
    lower: 'lager dan gewoonlijk', muchLower: 'veel lager dan gewoonlijk',
  },
  shiftRecent: {
    muchHigher: 'veel hoger dan de afgelopen dagen', higher: 'hoger dan de afgelopen dagen', usual: 'zoals de afgelopen dagen',
    lower: 'lager dan de afgelopen dagen', muchLower: 'veel lager dan de afgelopen dagen',
  },
  normalWas: (value: string) => `gewoonlijk ${value}`,
  lastWas: (days: number, value: string) => `afgelopen ${days} dagen ${value}`,
  effect: { helps: 'Dat helpt.', worsens: 'Dat werkt tegen.', none: 'Daar verandert weinig aan.' },
  noOutlook: 'Geen verwachting: het weermodel voorspelt dit niet.',
  /** Conclusie per maatstaf. */
  expect: {
    better: (name: string) => `${name} wordt de komende dagen waarschijnlijk beter.`,
    worse: (name: string) => `${name} wordt de komende dagen waarschijnlijk eerst nog slechter.`,
    mixed: (name: string) => `Geen duidelijke verandering verwacht voor ${lowerFirst(name)}.`,
  },
  now: (value: string, compared: string) => `Nu ${value}; ${compared}.`,
  source: 'Verbanden: waterbalans, verdamping, FWI en luchtkwaliteit; toets op de maandwaarden van deze plek zonder seizoen. Verwachting: weermodellen via Open-Meteo, geen meting.',
  tableTitle: 'Alle verbanden',
  tableText: 'Elk verband dat Symbios kent, met de richting, hoe sterk het in de gegevens van deze plek terug te zien is, en wat de verwachting voor de oorzaak zegt.',
  cause: 'Oorzaak',
  effectColumn: 'Gevolg',
  direction: 'Richting',
  more: (cause: string, effect: string, move: string) => `Meer ${lowerFirst(cause)}: ${lowerFirst(effect)} ${move}`,
  move: { up: 'stijgt', down: 'daalt' },
  /** Grondwater staat in meter onder maaiveld: een groter getal is dieper. */
  moveOf: { groundwater: { up: 'zakt (dieper)', down: 'komt omhoog' } } as Record<string, Pair>,
  here: 'Hier',
  next: 'Komende week',
  strength: { strong: 'Sterk', moderate: 'Duidelijk', weak: 'Zwak', none: 'Niet te zien' },
  against: 'Andersom',
};
