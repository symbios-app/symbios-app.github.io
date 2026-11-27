// Haalt periodiek data op en slaat die op in Supabase, zodat de history
// ook groeit als niemand de site bezoekt. Draait via .github/workflows/collect.yml.
//
// Nodig: SUPABASE_URL en SUPABASE_SERVICE_ROLE_KEY (als GitHub Secrets).

import { SOURCES } from '../src/lib/sources.js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.log('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY ontbreken – overslaan.');
  process.exit(0);
}

let failed = false;

for (const [id, source] of Object.entries(SOURCES)) {
  try {
    const snap = await source.fetch();
    const res = await fetch(`${url}/rest/v1/api_snapshots?on_conflict=source,observed_at`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=ignore-duplicates,return=minimal',
      },
      body: JSON.stringify(snap),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    console.log(`✓ ${id}: ${snap.value} @ ${snap.observed_at}`);
  } catch (e) {
    failed = true;
    console.error(`✗ ${id}: ${e.message}`);
  }
}

process.exit(failed ? 1 : 0);
