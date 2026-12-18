// Controle in een echte browser: elke pagina op telefoon- en desktopformaat, licht en donker, met
// toegankelijkheidscontrole (axe), console-fouten, horizontaal schuiven en de oude adressen.
//
//   npm run build && npx wrangler dev --port 8787   (in een andere terminal)
//   node scripts/browsercheck.mjs [basis-url] [map-voor-schermafbeeldingen]
//
// Met STANDAARD='{"text":"larger","details":true}' gelden die instellingen (src/data/local.ts, Defaults) vooraf.
//
// Chrome wordt gezocht op de gewone Windows-plek; anders: zet CHROME_PATH.
import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });

const PAGES = (process.env.PAGES ?? '/,/hoe-werkt-het,/tools/voorspellen,/tools/excel,/gebieden,/vergelijken,/mijn,/instellingen,/inloggen,/bronnen,/documentatie,/documentatie/berekeningen,/documentatie/changelogs,/developers,/developers/componenten,/developers/changelogs,/beheer,/bestaat-niet').split(',');
const STRUCTURE = ['page-has-heading-one', 'landmark-unique', 'heading-order'];
const SIZES = { telefoon: { width: 360, height: 780 }, desktop: { width: 1280, height: 900 } };

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--disable-gpu', '--renderer-process-limit=1'],
});
const problems = [];

for (const [size, viewport] of Object.entries(SIZES)) {
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport, colorScheme: scheme, reducedMotion: 'reduce' });
    if (process.env.STANDAARD) await context.addInitScript((json) => localStorage.setItem('symbios:standaard', json), process.env.STANDAARD);
    const page = await context.newPage();
    let where = '';
    page.on('pageerror', (e) => problems.push(`${where}: ${e.message}`));
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${where}: console ${m.type()}: ${m.text()}`); });
    for (const path of PAGES) {
      where = `${path} ${size} ${scheme}`;
      await page.goto(base + path, { waitUntil: 'networkidle', timeout: 60_000 });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (wide > 0) problems.push(`${where}: ${wide}px horizontaal schuiven`);
      // Op de telefoon is de navigatie een zwevende tabbalk onderin; op een groot scherm staat hij in de kop.
      const bar = await page.locator('.nav').evaluate((nav) => getComputedStyle(nav).position === 'fixed' && nav.getBoundingClientRect().bottom >= window.innerHeight - 48);
      if (bar !== (size === 'telefoon')) problems.push(`${where}: tabbalk ${bar ? 'onderin' : 'niet onderin'}`);
      const covered = await page.evaluate(() => getComputedStyle(document.body).paddingBottom);
      if (size === 'telefoon' && parseFloat(covered) < 40) problems.push(`${where}: inhoud valt onder de tabbalk`);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      // Ook drie regels van goede praktijk: één hoofdkop, unieke namen voor secties en koppen zonder gat.
      violations.push(...(await new AxeBuilder({ page }).withRules(STRUCTURE).analyze()).violations);
      for (const v of violations) problems.push(`${where}: axe ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
      // Op de telefoon is elke knop en keuze minstens 44 px hoog (Apple).
      if (size === 'telefoon') {
        const small = await page.evaluate(() => [...document.querySelectorAll('.button, .select, .input, .tab, .filter-chip, .segmented label')]
          .filter((el) => el.getClientRects().length && el.getBoundingClientRect().height < 43.5)
          .map((el) => `${el.className} "${(el.textContent ?? '').trim().slice(0, 24)}" ${Math.round(el.getBoundingClientRect().height)}px`));
        if (small.length) problems.push(`${where}: ${small.length} aanraakdoelen onder 44 px: ${small.slice(0, 3).join(' | ')}`);
      }
      if (shots) await page.screenshot({ path: `${shots}/${path.replace(/\W+/g, '_') || 'home'}-${size}-${scheme}.png`, fullPage: true });
    }
    await context.close();
  }
}

// Oude adressen en de testpagina zelf.
const page = await browser.newPage();
for (const old of ['/apitest', '/apitest.html', '/developers/api-test']) {
  await page.goto(base + old, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  const path = new URL(page.url()).pathname;
  const heading = await page.locator('h1').textContent({ timeout: 15_000 }).catch(() => null);
  console.log(`${old} → ${path} (${heading})`);
  if (path !== '/developers/api-test' || heading !== 'API-verkenner') problems.push(`${old}: komt niet op de testpagina uit`);
}
// De pagina Methodologie heet nu Bronnen.
await page.goto(base + '/methodologie', { waitUntil: 'domcontentloaded', timeout: 60_000 });
const sourcesPath = new URL(page.url()).pathname;
const sourcesHeading = await page.locator('h1').textContent({ timeout: 15_000 }).catch(() => null);
console.log(`/methodologie → ${sourcesPath} (${sourcesHeading})`);
if (sourcesPath !== '/bronnen' || sourcesHeading !== 'Bronnen') problems.push('/methodologie: komt niet op Bronnen uit');
await browser.close();

console.log(problems.length ? `\n${problems.length} problemen:\n${[...new Set(problems)].join('\n')}` : '\nGeen problemen gevonden.');
process.exit(problems.length ? 1 : 0);
