// Externe databronnen. Puur fetch + parse, zonder browser-afhankelijkheden,
// zodat dit bestand zowel in React als in scripts/collect.mjs (Node) werkt.
//
// Elke bron levert een "snapshot": { source, observed_at, value, payload }
//   source      – vaste id van de bron
//   observed_at – tijdstip van de meting volgens de bron (ISO)
//   value       – één numeriek datapunt voor grafiek/analyse
//   payload     – de volledige ruwe respons (wordt als jsonb opgeslagen)

export const SOURCES = {
  'open-meteo:amsterdam': {
    label: 'Temperatuur Amsterdam (Open-Meteo)',
    unit: '°C',
    // Open-Meteo ververst "current" ongeveer elke 15 minuten.
    ttlMs: 15 * 60 * 1000,
    async fetch() {
      const url =
        'https://api.open-meteo.com/v1/forecast' +
        '?latitude=52.37&longitude=4.89' +
        '&current=temperature_2m,relative_humidity_2m,wind_speed_10m' +
        '&timezone=GMT';
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Open-Meteo gaf HTTP ${res.status}`);
      const json = await res.json();
      return {
        source: 'open-meteo:amsterdam',
        // Open-Meteo geeft "2026-11-27T16:00" in GMT zonder zone-aanduiding.
        observed_at: new Date(json.current.time + ':00Z').toISOString(),
        value: json.current.temperature_2m,
        payload: json,
      };
    },
  },
};

export const DEFAULT_SOURCE = 'open-meteo:amsterdam';
