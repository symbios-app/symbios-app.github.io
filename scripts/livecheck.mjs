// Controle van een gebiedspagina met de ECHTE bronnen. Doet een volledige paginalading (±25 aanvragen,
// waarvan enkele zware bij Open-Meteo), dus alleen af en toe draaien.
//   npm run build && npx wrangler dev --port 8787
//   node scripts/livecheck.mjs [map-voor-beelden] [pad]
import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright-core';

const base = 'http://127.0.0.1:8787';
const shots = process.argv[2] ?? 'livecheck';
const path = process.argv[3] ?? '/gebieden/n2000~Kampina%20%26%20Oisterwijkse%20Vennen';
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--disable-gpu', '--renderer-process-limit=1'],
});
// Eén context: zo worden de antwoorden bewaard en niet opnieuw opgevraagd bij de andere formaten.
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
const page = await context.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(`paginafout: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`console: ${m.text().slice(0, 200)}`); });
page.on('requestfailed', (r) => { if (!/tile|wmts|wms/.test(r.url())) problems.push(`mislukt: ${new URL(r.url()).host} ${r.failure()?.errorText}`); });
page.on('response', (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${new URL(r.url()).host}${new URL(r.url()).pathname.slice(0, 40)}`); });

const settle = async () => {
  await page.waitForFunction(() => !document.querySelector('.loadingbox, .skeleton'), null, { timeout: 150_000 }).catch(() => problems.push('niet alles geladen binnen 150 s'));
  // De score en de themategels zeggen "Score wordt berekend…" en "Berekenen…" zolang een bron laadt.
  await page.waitForFunction(() => ['.banner-score', '.grid-5'].every((q) => !/Laden…|Berekenen…|wordt berekend/.test(document.querySelector(q)?.textContent ?? '')),
    null, { timeout: 150_000 }).catch(() => problems.push('score bleef laden'));
  await page.waitForTimeout(1500);
};
const shot = (name) => page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
const axe = async (where) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  violations.push(...(await new AxeBuilder({ page }).withRules(['page-has-heading-one', 'landmark-unique', 'heading-order']).analyze()).violations);
  for (const v of violations) problems.push(`${where}: axe ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (wide > 0) problems.push(`${where}: ${wide}px horizontaal schuiven`);
};

const started = Date.now();
await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 60_000 });
await page.locator('h1').waitFor({ timeout: 60_000 });
await settle();
console.log(`geladen in ${Math.round((Date.now() - started) / 1000)} s`);
console.log('titel:', await page.locator('h1').textContent());
console.log('score:', (await page.locator('.banner-score').innerText()).replace(/\s+/g, ' '));
console.log('thema’s:', (await page.locator('.grid-5').innerText()).replace(/\s+/g, ' '));
for (const row of await page.locator('.driver-row').allInnerTexts()) console.log('wat speelt mee:', row.replace(/\s+/g, ' '));
await shot('overzicht');
await axe('overzicht');

for (const tab of ['Biodiversiteit', 'Soorten', 'Water', 'Bodem', 'Klimaat en weer', 'Lucht']) {
  await page.getByRole('tab', { name: tab, exact: true }).click();
  await settle();
  const name = tab.toLowerCase().split(' ')[0];
  await shot(name);
  await axe(name);
  console.log(`${tab}:`, (await page.locator('.tabpanel').innerText()).replace(/\s+/g, ' ').slice(0, 260));
}

// De verbanden zoals ze op deze plek gevonden zijn.
await page.getByRole('tab', { name: 'Analyse', exact: true }).click();
await settle();
const relations = page.getByRole('region', { name: 'Alle verbanden' }).last();
await relations.locator('tbody tr').first().waitFor({ timeout: 60_000 }).catch(() => problems.push('geen verbandentabel'));
for (const row of await relations.locator('tbody tr').allInnerTexts()) console.log('verband:', row.replace(/\s+/g, ' '));

await page.getByRole('tab', { name: 'Overzicht', exact: true }).click();
await page.setViewportSize({ width: 360, height: 780 });
await page.emulateMedia({ colorScheme: 'dark' });
await settle();
await shot('telefoon-donker');
await axe('telefoon donker');

await page.setViewportSize({ width: 1280, height: 900 });
await page.emulateMedia({ colorScheme: 'light' });
await page.goto(`${base}/gebieden`, { waitUntil: 'networkidle', timeout: 90_000 });
await page.locator('.map-explore.leaflet-container').waitFor();
await page.locator('.map-explore').click({ position: { x: 420, y: 260 } });
await page.waitForTimeout(4000);
console.log('verkennen:', (await page.locator('.explore-side').innerText()).replace(/\s+/g, ' ').slice(0, 300));
await shot('verkennen');
await axe('verkennen');
await page.goto(base, { waitUntil: 'networkidle' });
await shot('start');
await axe('start');

await browser.close();
console.log(problems.length ? `\n${problems.length} meldingen:\n${[...new Set(problems)].join('\n')}` : '\nGeen problemen gevonden.');
