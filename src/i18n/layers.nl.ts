// Kaartlagen over het leefgebied (src/features/map/overlays.ts). De legenda's volgen de volgorde van de kleuren daar.
export const layers = {
  title: 'Kaartlaag',
  none: 'Geen',
  clickHint: 'Klik op de kaart voor wat de laag op die plek zegt.',
  loading: 'Laden…',
  nothing: 'Geen gegevens op dit punt.',
  failed: 'De bron antwoordt niet.',
  partial: 'De bron levert nu niet alle kaarttegels; probeer het later opnieuw.',
  search: 'zoekgebied',
  nitrogenUnit: 'mol N/ha per jaar',
  soilmap: { name: 'Bodemkaart', about: 'Bodemtype volgens de bodemkaart 1:50.000.', legend: [] as string[] },
  habitat: {
    name: 'Habitattypen',
    about: 'Gekarteerde habitattypen in Natura 2000-gebieden, de meest recente kartering.',
    legend: ['Zee- en getijdennatuur', 'Duinen en zandverstuivingen', 'Stilstaande en stromende zoete wateren', 'Vochtige en droge heide',
      'Jeneverbesstruweel', 'Graslanden', 'Hoogveen en moeras', 'Bossen', 'Onbekend'],
  },
  natureNetwork: { name: 'Natuurnetwerk Nederland', about: 'Natuurgebieden en de verbindingen ertussen.', legend: ['Natuurnetwerk Nederland'] },
  landcover: {
    name: 'Landbedekking',
    about: 'Wat het land bedekt, per 10 m, uit satellietbeelden van 2021.',
    legend: ['Bomen', 'Struiken', 'Grasland', 'Akkers', 'Bebouwing', 'Kaal of schaars begroeid', 'Sneeuw en ijs', 'Open water',
      'Moeras', 'Mangrove', 'Mos en korstmos'],
  },
  farmland: {
    name: 'Landbouwpercelen',
    about: 'Gewaspercelen van dit jaar (BRP); zichtbaar als je inzoomt.',
    legend: ['Grasland', 'Bouwland', 'Natuurterrein', 'Overige', 'Braakland'],
  },
  protected: { name: 'Beschermde gebieden', about: 'Beschermde gebieden van de hele wereld (WDPA).', legend: [] as string[] },
  treeLoss: { name: 'Boomkroonverlies', about: 'Waar tussen 2001 en 2023 bos verdween, per 30 m uit Landsat-beelden.', legend: ['Verlies 2001–2023'] },
  nitrogen: {
    name: 'Stikstofdepositie',
    about: 'Totale stikstofdepositie in mol N per hectare per jaar, berekend door het RIVM (per km²).',
    legend: ['minder dan 1.000', '1.000 – 1.500', '1.500 – 2.000', '2.000 – 2.500', '2.500 – 3.000', '3.000 – 3.500', '3.500 of meer'],
  },
};
