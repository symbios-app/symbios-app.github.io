# Symbios – testsite

React + Vite-site die draait op GitHub Pages: <https://symbios-app.github.io>

De site haalt data op bij een externe API (Open-Meteo, gratis en zonder key), slaat elke meting op in
Supabase, toont de history als grafiek en analyseert de datapunten (gemiddelde, min/max, spreiding,
trend, uitschieters).

## Hoe het werkt

```
Externe API ──► getLatest() ──► Supabase (api_snapshots) ──► history + analyse
                  │  cache-lagen:
                  │   1. localStorage (deze browser, 15 min)
                  │   2. Supabase: laatste meting < 15 min oud (gedeeld door alle bezoekers)
                  │   3. pas dan een echte API-call
GitHub Action (elke 15 min) ──► scripts/collect.mjs ──► Supabase
```

- `src/lib/sources.js` – de externe bronnen. Een nieuwe bron toevoegen = één object erbij.
- `src/lib/history.js` – opslaan, history ophalen en de cache-logica.
- `src/lib/analysis.js` – de analyse; draait in de browser, dus gratis en onbeperkt.
- `supabase/schema.sql` – tabel, beveiliging (RLS) en een view met dag-statistieken.
- `.github/workflows/deploy.yml` – bouwt en publiceert de site bij elke push naar `main`.
- `.github/workflows/collect.yml` – verzamelt elke 15 minuten data, ook zonder bezoekers.

Zonder Supabase-instellingen werkt de site ook: de history wordt dan lokaal in de browser bewaard.

## Eenmalige setup

1. **GitHub Pages aanzetten:** repo → Settings → Pages → *Source: GitHub Actions*.
2. **Supabase-project maken** op <https://supabase.com> en `supabase/schema.sql` uitvoeren in de SQL Editor.
3. **Secrets toevoegen:** repo → Settings → Secrets and variables → Actions:
   - `VITE_SUPABASE_URL` – Project URL
   - `VITE_SUPABASE_ANON_KEY` – anon / publishable key (deze is publiek; RLS beschermt de data)
   - `SUPABASE_SERVICE_ROLE_KEY` – alleen voor de verzamel-Action, nooit in de frontend
4. Start *Actions → Deploy naar GitHub Pages → Run workflow* opnieuw zodat de keys worden meegebouwd.

## Lokaal ontwikkelen

```bash
cp .env.example .env.local   # vul je Supabase-gegevens in
npm install
npm run dev
```

## Let op

- GitHub Pages host alleen statische bestanden. Node.js wordt gebruikt om te bouwen en in de
  GitHub Action, niet als server. Alles in de frontend is zichtbaar voor bezoekers, dus **geen
  geheime API-keys in `VITE_`-variabelen**. Voor API's met een geheime key: gebruik een Supabase
  Edge Function of de verzamel-Action.
- De insert-policy in `schema.sql` laat bezoekers metingen toevoegen (handig voor een testsite).
  Haal hem weg als alleen de Action mag schrijven.
