// The tools (home page and /tools/...), the Excel export and the How it works page.
import type { howto as nlHowto, tools as nlTools } from './tools.nl';

export const tools: typeof nlTools = {
  title: 'Tools',
  lead: 'Pick a tool; then pick the spot.',
  groups: { look: 'View and compare', ahead: 'Look ahead', data: 'Use the data', follow: 'Follow' },
  items: {
    kaartlagen: ['Map layers', 'Soil, habitat types, nitrogen, land cover and more on the map of a spot.'],
    vergelijken: ['Compare', 'Put spots side by side, with an explanation of the differences.'],
    rapport: ['Report', 'Everything about a spot on paper or as a PDF.'],
    voorspellen: ['Forecast', 'How a measure will probably develop in the coming months, tested on earlier years.'],
    verbanden: ['Find relations', 'Which measures rise and fall together, and with what delay.'],
    excel: ['Export to Excel', 'All series of a spot in one Excel file, per day, week, month or year.'],
    'eigen-gegevens': ['Own data', 'Put your own measurements (CSV) next to the open sources.'],
    volgen: ['Follow and warnings', 'Follow a spot and set limits you want to watch.'],
  },
  all: 'All tools',
  choose: 'Choose a spot',
  chooseHint: 'Search for a nature area, place or address, or pick an area you follow.',
  featured: 'Well-known areas',
  unknown: 'This tool does not exist.',
  excel: {
    place: 'Spot',
    otherPlace: 'Other spot',
    loading: 'Loading series…',
    ready: (n: number) => `${n} ${n === 1 ? 'series' : 'series'} in this period`,
    failed: (names: string) => `Not loaded: ${names}.`,
    still: 'Not everything has loaded yet; what is there goes into the file.',
    nothing: 'No data in this period.',
    step: 'Per',
    download: 'Download Excel',
    groups: { weather: 'weather and soil', climate: 'frost and sun', air: 'air', nature: 'records', species: 'species', water: 'groundwater', river: 'river', satellite: 'satellite' },
    sheet: {
      data: 'Data', about: 'Notes', place: 'Spot',
      date: 'Date', variable: 'Measure', unit: 'Unit', source: 'Source', link: 'Link', step: 'Step', from: 'First', to: 'Last', values: 'Values',
      steps: { day: 'day', week: 'week', month: 'month', year: 'year' },
      name: 'Name', ref: 'Reference', period: 'Period', made: 'Made on',
      note: 'From open sources via Symbios. Credit the sources in the Notes sheet when you use the data. Weeks start on Monday; sums and means as on the site.',
    },
  },
};

export const howto: typeof nlHowto = {
  title: 'How it works',
  lead: 'Symbios brings together open data about nature for each spot: how it is doing now, how it was and what is likely to come.',
  steps: [
    ['Choose a spot', 'A nature area, a place, a point on the map or a shape you draw, anywhere in the world.'],
    ['Read the condition', 'One verdict on water, soil, air and climate, with the measurements and species behind it.'],
    ['Compare', 'With the same period in earlier years, or with other spots.'],
    ['Use the tools', 'Forecast, find relations, export to Excel or make a report.'],
  ],
  dataTitle: 'Where the data comes from',
  dataText: 'Everything comes from open sources: weather and air models, groundwater wells, species records, satellite images and government maps. Each chart names its source.',
  dataLink: 'All sources',
  audienceTitle: 'Who it is for',
  audiences: [
    ['Site managers', 'See how your area is doing, record your measures and see what happened afterwards.'],
    ['Policy', 'Back up choices with measurements and expectations per area.'],
    ['Researchers', 'Choose the period and step yourself, export the series and share exactly what you see with a link.'],
    ['Everyone interested', 'Find out what lives near you and how the seasons run.'],
  ],
  more: 'More in the documentation',
  start: 'Choose a spot',
};
