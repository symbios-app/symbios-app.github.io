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
};
