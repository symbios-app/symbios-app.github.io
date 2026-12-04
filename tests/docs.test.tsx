// @vitest-environment jsdom
// De documentatie: de Markdown-lezer, beide talen even compleet, kloppende links en ankers, en de pagina op de site.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../src/app/App';
import { PreferencesProvider } from '../src/app/preferences';
import { DOC_FILES, DOC_PAGES, resolveFor } from '../src/features/docs/Docs';
import { Markdown, parseMarkdown, slug, type Block } from '../src/features/docs/markdown';
import type { Lang } from '../src/i18n';
import { en } from '../src/i18n/en';
import { nl } from '../src/i18n/nl';

const LANGS: Lang[] = ['nl', 'en'];
const read = (lang: Lang, file: string) => readFileSync(join(process.cwd(), 'docs', lang, `${file}.md`), 'utf8');
const headings = (blocks: Block[], level?: number) =>
  blocks.filter((b): b is Extract<Block, { type: 'heading' }> => b.type === 'heading' && (level === undefined || b.level === level));

afterEach(() => { cleanup(); localStorage.clear(); });

describe('Markdown-lezer', () => {
  it('maakt koppen met ankers, lijsten met een niveau dieper, tabellen en code', () => {
    const blocks = parseMarkdown([
      '# Titel', '', '## Één kop', '', 'Een alinea', 'over twee regels.', '',
      '- punt **vet**', '  - dieper', '    vervolg', '- tweede', '', '1. eerste', '2. tweede', '',
      '| a | b |', '| --- | --- |', '| 1 | `x` |', '', '```', 'code | geen tabel', '```', '', '## Één kop',
    ].join('\n'));
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'heading', 'paragraph', 'list', 'list', 'table', 'code', 'heading']);
    expect(headings(blocks).map((h) => h.id)).toEqual(['titel', 'een-kop', 'een-kop-1']);
    expect(blocks[2]).toEqual({ type: 'paragraph', text: 'Een alinea over twee regels.' });
    expect(blocks[3]).toEqual({ type: 'list', ordered: false, items: [
      { text: 'punt **vet**', children: [{ text: 'dieper vervolg', children: [] }] },
      { text: 'tweede', children: [] },
    ] });
    expect(blocks[4]).toMatchObject({ type: 'list', ordered: true });
    expect(blocks[5]).toEqual({ type: 'table', head: ['a', 'b'], rows: [['1', '`x`']] });
    expect(slug('Wat is een `Area`?')).toBe('wat-is-een-area');
  });

  it('bouwt elementen in plaats van HTML, en zet links om', () => {
    const resolve = resolveFor('nl');
    const { container } = render(
      <MemoryRouter>
        <Markdown resolve={resolve} blocks={parseMarkdown('<b>geen html</b> *schuin* [score](berekeningen.md#toestandsscore) [x](https://example.org) [y](onbekend.md)')} />
      </MemoryRouter>,
    );
    expect(container.querySelector('b')).toBeNull();
    expect(container.textContent).toContain('<b>geen html</b>');
    expect(container.querySelector('em')?.textContent).toBe('schuin');
    const links = [...container.querySelectorAll('a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/documentatie/berekeningen#toestandsscore', 'https://example.org']);
    expect(links[1].getAttribute('rel')).toBe('noreferrer');
  });
});

describe('documentatiebestanden', () => {
  it('heeft elke pagina in beide talen, met evenveel hoofdstukken', () => {
    for (const lang of LANGS) {
      const files = readdirSync(join(process.cwd(), 'docs', lang)).filter((f) => f.endsWith('.md')).sort();
      expect(files).toEqual(Object.values(DOC_FILES[lang]).map((f) => `${f}.md`).sort());
    }
    for (const page of DOC_PAGES) {
      const [a, b] = LANGS.map((lang) => parseMarkdown(read(lang, DOC_FILES[lang][page])));
      expect(headings(a, 1)).toHaveLength(1);
      expect(headings(b, 2).length, page).toBe(headings(a, 2).length);
      expect(headings(b, 3).length, page).toBe(headings(a, 3).length);
      expect(a.filter((x) => x.type === 'table').length, page).toBe(b.filter((x) => x.type === 'table').length);
    }
  });

  it('linkt alleen naar bestaande pagina\'s en koppen', () => {
    for (const lang of LANGS) {
      const ids = new Map(DOC_PAGES.map((page) => [page, new Set(headings(parseMarkdown(read(lang, DOC_FILES[lang][page]))).map((h) => h.id))]));
      const resolve = resolveFor(lang);
      for (const page of DOC_PAGES) {
        for (const [, href] of read(lang, DOC_FILES[lang][page]).matchAll(/\]\(([^)\s]+)\)/g)) {
          const target = resolve(href);
          expect(target.kind, `${lang}/${page}: ${href}`).not.toBe('text');
          if (target.kind !== 'internal' || !target.to.startsWith('/documentatie')) continue;
          const [path, hash] = target.to.split('#');
          const to = (path.split('/')[2] ?? 'overzicht') as (typeof DOC_PAGES)[number];
          expect(DOC_PAGES, href).toContain(to);
          if (hash) expect(ids.get(to)!.has(hash), `${lang}/${page}: ${href}`).toBe(true);
        }
      }
    }
  });
});

describe('documentatiepagina', () => {
  const open = (path: string) => render(
    <PreferencesProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </PreferencesProvider>,
  );

  it('toont een pagina met ankers en de lijst met pagina\'s', async () => {
    open('/documentatie/berekeningen#toestandsscore');
    expect((await screen.findByRole('heading', { level: 1, name: 'Berekeningen' })).textContent).toBe('Berekeningen');
    expect((await screen.findByRole('heading', { level: 2, name: 'Toestandsscore' })).id).toBe('toestandsscore');
    const nav = screen.getByRole('navigation', { name: nl.docs.pages });
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe(nl.docs.names.berekeningen);
  });

  it('toont de Engelse tekst als de taal Engels is', async () => {
    localStorage.setItem('symbios:lang', 'en');
    open('/documentatie/gebruik');
    expect((await screen.findByRole('heading', { level: 1, name: 'Usage' })).textContent).toBe('Usage');
    expect(await screen.findByRole('heading', { level: 3, name: 'Outside the Netherlands' })).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: en.docs.pages });
    expect(within(nav).getByRole('link', { name: en.docs.names.api }).getAttribute('href')).toBe('/documentatie/api');
  });
});
