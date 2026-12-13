# Development

This document is for people working on Symbios. The full product specification is in `docs/SPEC.md`, the working
agreements in `CLAUDE.md` and the decisions in `docs/decisions/` (all in Dutch).

## Architecture

- **One Cloudflare Worker** (`wrangler.jsonc`) does two things:
  - it serves the static site from `./dist` (React + Vite);
  - it answers the API under `/api/*` (Hono), through `assets.run_worker_first: ["/api/*"]`, with cron triggers.
- **The browser** fetches the open sources without a key directly (`src/data/live/`), with a cache in IndexedDB and a
  brake per source. Sources with a key only go through the Worker.
- **Supabase** (Postgres + PostGIS) handles accounts, groups, shared follow lists, warnings and measures (with
  Realtime). The budget guard also lives in Supabase. Every table has RLS and explicit grants.
- **Deployment:** every push to `main` is built by Cloudflare Workers Builds (`npm run build`) and deployed
  (`npx wrangler deploy`).

## Folders

```
src/app/             routes (pages load lazily), layout, language/appearance, useAsync
src/ui/              tokens.css, ui.css, dashboard.css, components.tsx, PeriodPicker, tones
src/charts/          TimeChart, Scatter, Sparkline, export (CSV/SVG/PNG)
src/data/            types, variables (+ SOURCES), areas (area references, search), local (browser storage), items
  live/              open sources from the browser: http (cache + brake), weather, grid, gbif, bro, soil, refresh
  remote/            Supabase: account, groups, shared data
src/features/        home, explore, dashboard, compare, mine, report, about, developers, docs, account, settings, map
src/i18n/            nl.ts is the source; en.ts has the same type
src/apitest/         the API test page (separate entry, temporary)
shared/              pure functions for frontend and Worker: score, forecast, reconstruct, fwi, contrast, region,
                     aggregate, monthly, analysis, csv, threshold, fresh, geo, dates
worker/              Hono API + cron: routes/, sources/, lib/ (guard)
supabase/migrations/ SQL migrations
docs/                SPEC.md, decisions/, nl/ and en/ (this documentation)
changelogs.md        what changed in each version (English); changelogs.nl.md is the Dutch one
tests/               Vitest tests, with simulated sources in tests/fakeSources.ts
scripts/             browsercheck.mjs, livecheck.mjs
```

## Commands

| Command | What |
| --- | --- |
| `npm run dev` | Local frontend (Vite) |
| `npm run build` | Production build to `dist/` |
| `npm test` | Vitest, without real calls |
| `npm run lint` / `npm run typecheck` | ESLint and TypeScript |
| `npm run check` | Lint, typecheck, tests and build |
| `npx wrangler dev --port 8787 --ip 127.0.0.1` | Site, API and redirects locally |
| `node scripts/browsercheck.mjs` | All pages: axe (WCAG AA), console, phone and desktop, light and dark |
| `node scripts/livecheck.mjs [folder] [path]` | One area page with the real sources (use sparingly) |

`browsercheck.mjs` takes only some pages with `PAGES=/a,/b`. In Git Bash set `MSYS_NO_PATHCONV=1` first, otherwise
`/` becomes a path. Worker secrets for local use are in `.dev.vars` (not in Git).

## Way of working

- **Before every push** lint, typecheck, `npm test`, `npm run build` and the browser check must pass. A push to
  `main` goes live directly.
- **Tests use simulated responses.** Check against real sources only in a targeted way, because Open-Meteo has a
  daily limit.
- **Low memory:**
  - run checks one after another;
  - Vitest with at most two workers (`--maxWorkers=1` on a tight machine);
  - stop `wrangler dev` after use.
- **Record decisions:** in `docs/decisions/NNN-title.md` (context, decision, consequences).
- **Documentation:** update the documentation (`docs/nl/` and `docs/en/`) when a feature changes. Both languages have
  the same files; a test checks that.
- **Changelogs:** every change goes into `changelogs.md` and `changelogs.nl.md` (same versions and items), with who asked
  for it: a role such as the developer, a user or an expert, not a name. The site shows these files at
  `/documentatie/changelogs` and `/developers/changelogs`.
- **Components:** a new building block in `src/ui/components.tsx` also goes on `/developers/componenten`; a test checks
  that.

## Coding rules

- **TypeScript** for all new code.
- **Every data point** carries a value, unit, source, time, resolution and confidence tier (1–3), and optionally a
  status (`ok` or `suspect`).
- **Coordinates** are always WGS84 (EPSG:4326) internally. RD New (EPSG:28992) is only converted on import.
- **Unit conversions** live in one place, with tests.
- **Calculations** (score, thresholds, FWI, regression, trends, forecasts, the compare explanation) are deterministic
  pure functions with tests.
- **No invented data.** Test data only lives in `tests/`.
- **Every place** works equally well: new features work on an `Area` from `resolveArea()`, not on a fixed list.
  Also outside the Netherlands: use the boxes in `shared/region.ts` to skip sources that have nothing there.
- **Texts:** `src/i18n/nl.ts` is the source; `en.ts` must have the same type. Write plain language.
- **Attribution** in the interface where licences require it.

## Budget guard

See `docs/decisions/001-budgetbewaking.md`. The free limits of Cloudflare and Supabase are hard.

- **Cloudflare Workers Free:**
  - 100,000 requests per day;
  - 10 ms CPU per invocation;
  - 50 external subrequests per invocation;
  - at most 5 cron triggers.
- **Supabase Free:** 500 MB.
  - Do not keep hourly raw data for years.
  - History goes from hour to day (2 years) to month.
  - Measurements are stored in `real` columns.
- **In the Worker** every external call goes through `guarded()` from `worker/lib/guard.ts`. Coordinates in cache keys
  go through `gridKey()`.
- **A new source** first gets a row in `api_quota`, at about half of the official limit.
- **A new growing table** gets the `refuse_when_frozen` trigger and a row in `retention_policy`.
- **Limits** in `api_quota` and `storage_guard` are never raised without consultation.

In the browser every source has a brake (`src/data/live/http.ts`): a minimum gap between requests and only a few at a
time, plus a cache with a fixed retention per kind of data (see [Data](data.md)).

## Adding a source

1. Check whether the source works without a key and with CORS. If so, it may run in the browser
   (`src/data/live/`); otherwise only in the Worker (`worker/sources/`).
2. Give the source a brake in `http.ts` (`LIMITS`) or a row in `api_quota`.
3. Cache according to the retention times in `docs/SPEC.md` §4. For coordinates use `gridKey()` or fixed model
   points.
4. Add the source to `SOURCES` and to the Sources page (`about.rows` and `about.facts` in `src/i18n/extra.*.ts`),
   with licence and limitations.
5. Write tests with a simulated response in `tests/fakeSources.ts`.
6. Know where the source applies. Then use the boxes in `shared/region.ts`, so Symbios does not query it elsewhere.
7. If the browser calls the source, add the host to `connect-src` in `public/_headers`; otherwise the browser blocks
   it (`tests/headers.test.ts` checks the data layer).

## Supabase

- **Migrations** are in `supabase/migrations/`. Every table has RLS on and explicit `grant`s.
- **Accounts:** email (one-time link) and Google. Groups work with an invitation code.
- **Still manual for the administrator:** the Auth URLs, the Google provider and own SMTP (see
  `docs/decisions/005-groepen.md`).
- **Admins** are in `public.admins`. You add that row by hand in the SQL Editor, not in a migration:
  `insert into public.admins (user_id) select id from auth.users where email = '…';`. The admin functions
  (`admin_overview`, `admin_set_quota`, `admin_set_storage`) check `is_admin()` themselves.

## Security

Zero trust: every request is checked, nobody gets more than needed (`docs/decisions/026-zero-trust.md`).

- **Website:** `public/_headers` with a Content-Security-Policy (only scripts from the site, no inline scripts, data
  only from the known sources), `X-Frame-Options: DENY`, HSTS and `nosniff`. Text from a source that Leaflet shows
  as HTML always goes through `escapeHtml()`.
- **Worker:** security headers on every response, no calls from other sites, a limit per address (Cloudflare rate
  limiting) and small, checked input. The hard limit for external sources is the budget guard, which closes when
  anything is missing.
- **Database:** visitors (`anon`) have no rights on any table; signed-in users only on their own tables, with RLS.
  Functions are closed by default. Realtime uses private channels (`user:<id>`, `group:<id>`) with a message
  without content; who may hear a channel is a policy on `realtime.messages`.
- **Secrets** only as Worker secrets; `/api/health` says what works, not which keys exist.

## Accessibility and design

- **WCAG 2.2 AA:** the browser check runs axe on every page, in light and dark, on phone and desktop.
- **Design** like apple.com and iOS (`docs/decisions/006-ios-ontwerp.md`, `007-apple-ontwerp.md`):
  - neutral surfaces, a green tint, and a colour per subject;
  - Inter with optical sizes;
  - calm effects, with less motion when the user asks for it.
