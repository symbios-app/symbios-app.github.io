// Maakt een nieuwe sleutel voor de Worker (WORKER_TOKEN) en zet die als Worker-secret. De sleutel zelf wordt nergens
// getoond of bewaard; je krijgt alleen de SQL met de SHA-256 ervan, voor de tabel private.worker_tokens.
// Zie docs/decisions/020-worker-toegang.md. Gebruik: node scripts/worker-token.mjs
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';

const token = randomBytes(32).toString('base64url');
const put = spawnSync('npx', ['wrangler', 'secret', 'put', 'WORKER_TOKEN'], {
  input: token, stdio: ['pipe', 'inherit', 'inherit'], shell: process.platform === 'win32',
});
if (put.status !== 0) {
  console.error('wrangler secret put is mislukt; er is niets veranderd.');
  process.exit(1);
}
const hash = createHash('sha256').update(token).digest('hex');
console.log(`\nVoer dit uit in Supabase (SQL Editor), of geef het aan Claude:\n
insert into private.worker_tokens (hash, note) values (decode('${hash}', 'hex'), 'Worker symbios-app ${new Date().toISOString().slice(0, 10)}');
`);
