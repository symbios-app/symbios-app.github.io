// Natuurtypen op een gebiedspagina, en de uitleg voor wie geen natuurexpert is (vragen als ingang, waarom een thema ertoe doet).
export const nature = {
  title: 'Natuurtypen',
  habitatsTitle: 'Habitattypen (Natura 2000)',
  habitatsWhole: (years: string | null) => `Het hele gebied volgens de habitattypenkaart${years ? ` (veldwerk ${years})` : ''}.`,
  habitatsNear: 'Vlakken van de habitattypenkaart in en rond deze plek (alles wat het kader raakt).',
  habitatsPartial: 'Alleen de eerste 3000 vlakken; kies een kleiner gebied voor alles.',
  habitatsNone: 'Hier staan geen habitattypen op de kaart.',
  habitatsSource: 'habitattypenkaart Natura 2000, BIJ12 en provincies',
  type: 'Type',
  area: 'Oppervlakte',
  qualityTitle: 'Kwaliteit',
  qualityInfo: 'Zoals de provincie die vastlegde bij het karteren: goed, matig of slecht ontwikkeld.',
  quality: ['goed', 'matig', 'slecht', 'onbekend'],
  landTitle: 'Landbedekking',
  landSource: 'ESA WorldCover 2021 (CC BY 4.0), geteld binnen de grens',
};

export const ask = {
  title: 'Wat wil je weten?',
  drought: 'Is het hier droger dan normaal?',
  fire: 'Hoe groot is het brandrisico?',
  nitrogen: 'Krijgt de natuur te veel stikstof?',
  species: 'Welke soorten leven hier?',
  types: 'Welke natuurtypen liggen hier?',
  compare: 'Hoe verhoudt dit gebied zich tot een ander?',
};

/** Waarom een thema ertoe doet, in één of twee zinnen bovenaan het tabblad. */
export const why = {
  biodiversity: 'Hoeveel soorten er gemeld worden en welke natuurtypen er liggen. Meer meldingen kan ook betekenen dat er meer mensen kijken.',
  water: 'Te laag grondwater laat natte natuur verdrogen, zoals venen, vennen en vochtige heide. Lager dan in eerdere jaren is een signaal.',
  soil: 'De bodem bepaalt welke planten er kunnen groeien. Hij verandert langzaam: gebruik hem om te zien wat hier past.',
  climate: 'Droogte, hitte en brandrisico: zie of een periode uitzonderlijk is en wanneer er brandgevaar is.',
  air: 'Stikstof uit de lucht maakt de bodem voedselrijk, waardoor gras en brandnetel zeldzame planten verdringen. Boven de grens voor deze plek kan dat gebeuren.',
};
