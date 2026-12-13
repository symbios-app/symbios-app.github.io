// De documentatie uit docs/nl en docs/en als pagina's op de site. De Markdown-bestanden zijn de bron; deze pagina
// leest ze in de gekozen taal en zet links tussen de bestanden om naar adressen op de site. De changelogs staan in de
// hoofdmap (changelogs.md en changelogs.nl.md) en zijn ook te zien onder Developers.
import { useEffect, useMemo, type ReactNode } from 'react';
import { NavLink, useLocation, useParams } from 'react-router';
import { useMessages, usePreferences } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { useTitle } from '../../app/useTitle';
import type { Lang } from '../../i18n';
import { ErrorState, Loading } from '../../ui/components';
import { NotFound } from '../misc/NotFound';
import { Markdown, parseMarkdown, type Block, type Resolve } from './markdown';

export const DOC_PAGES = ['overzicht', 'gebruik', 'gegevens', 'berekeningen', 'ontwikkelen', 'api', 'changelogs'] as const;
export type DocPage = (typeof DOC_PAGES)[number];

/** Welk bestand bij welke pagina hoort, per taal. */
export const DOC_FILES: Record<Lang, Record<DocPage, string>> = {
  nl: {
    overzicht: 'docs/nl/README.md', gebruik: 'docs/nl/gebruik.md', gegevens: 'docs/nl/gegevens.md', berekeningen: 'docs/nl/berekeningen.md',
    ontwikkelen: 'docs/nl/ontwikkelen.md', api: 'docs/nl/api.md', changelogs: 'changelogs.nl.md',
  },
  en: {
    overzicht: 'docs/en/README.md', gebruik: 'docs/en/usage.md', gegevens: 'docs/en/data.md', berekeningen: 'docs/en/calculations.md',
    ontwikkelen: 'docs/en/development.md', api: 'docs/en/api.md', changelogs: 'changelogs.md',
  },
};

const SOURCES = import.meta.glob<string>(['../../../docs/nl/*.md', '../../../docs/en/*.md', '../../../changelogs*.md'], { query: '?raw', import: 'default' });
export const docPath = (page: DocPage) => (page === 'overzicht' ? '/documentatie' : `/documentatie/${page}`);

/** Links in docs/<taal>/: naar een ander bestand (wordt een pagina op de site), een anker, de site of buiten. */
export function resolveFor(lang: Lang): Resolve {
  const byFile = new Map<string, DocPage>(DOC_PAGES.map((page) => [DOC_FILES[lang][page], page]));
  return (href) => {
    if (/^https?:\/\//.test(href)) return { kind: 'external', href };
    if (href.startsWith('#')) return { kind: 'anchor', href };
    if (href.startsWith('/')) return { kind: 'internal', to: href };
    const [file, hash] = href.split('#');
    const page = byFile.get(new URL(file, `https://symbios/docs/${lang}/`).pathname.slice(1));
    return page ? { kind: 'internal', to: `${docPath(page)}${hash ? `#${hash}` : ''}` } : { kind: 'text' };
  };
}

type Heading = Extract<Block, { type: 'heading' }>;
const isHeading = (level: number) => (b: Block): b is Heading => b.type === 'heading' && b.level === level;

/** Alleen de versies: de inleiding erboven is voor wie het bestand op GitHub leest. "V3.4:" heet hier "V3.4". */
export function versionsOf(source: string): Block[] {
  const blocks = parseMarkdown(source);
  return blocks.slice(blocks.findIndex(isHeading(2))).map((b) => (b.type === 'heading' ? { ...b, text: b.text.replace(/:$/, '') } : b));
}

/** Een pagina in de gekozen taal; `null` is een pagina die er niet is. */
export function useDoc(page: DocPage | null) {
  const { lang } = usePreferences();
  const { hash } = useLocation();
  const file = page ? DOC_FILES[lang][page] : '';
  const { data, error, loading, retry } = useAsync(file, () => SOURCES[`../../../${file}`]?.() ?? Promise.reject(new Error(file)));
  const blocks = useMemo(() => (!data ? [] : page === 'changelogs' ? versionsOf(data) : parseMarkdown(data)), [data, page]);

  // Een link naar een kop op een andere pagina: daarheen zodra de tekst er staat.
  useEffect(() => {
    if (!data || !hash) return;
    const target = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (target && 'scrollIntoView' in target) target.scrollIntoView();
  }, [data, hash]);

  return { page, file, blocks, error, loading, retry, title: blocks.find(isHeading(1))?.text };
}

/** De tekst met ernaast de koppen van deze pagina; `children` (de lijst met pagina's) staat daarboven. */
export function DocText({ doc, label, children }: { doc: ReturnType<typeof useDoc>; label: string; children?: ReactNode }) {
  const d = useMessages().docs;
  const { lang } = usePreferences();
  const resolve = useMemo(() => resolveFor(lang), [lang]);
  const contents = doc.blocks.filter(isHeading(2));
  return (
    <div className="docs-layout">
      <nav className="docs-nav" aria-label={label}>
        {children}
        {contents.length > 2 && (
          <>
            <p className="docs-nav-title" id="op-deze-pagina">{d.onPage}</p>
            <ul aria-labelledby="op-deze-pagina" className={doc.page === 'changelogs' ? 'docs-nav-versions' : undefined}>
              {contents.map((h) => <li key={h.id}><a href={`#${h.id}`}>{h.text.replace(/[`*]/g, '')}</a></li>)}
            </ul>
          </>
        )}
      </nav>
      <article className="doc">
        {doc.loading ? <Loading lines={8} />
          : doc.error ? <ErrorState message={doc.error} onRetry={doc.retry} />
            : <Markdown blocks={doc.blocks} resolve={resolve} skipTitle />}
        <p className="doc-file muted">{d.file(doc.file)}</p>
      </article>
    </div>
  );
}

export default function Docs() {
  const d = useMessages().docs;
  const { page = 'overzicht' } = useParams();
  const known = (DOC_PAGES as readonly string[]).includes(page) ? (page as DocPage) : null;
  const doc = useDoc(known);
  const title = doc.title ?? (known ? d.names[known] : d.title);
  useTitle(known === 'overzicht' ? d.title : `${title} – ${d.title}`);

  if (!known) return <NotFound />;
  return (
    <div className="page docs">
      <div className="page-head">
        <p className="eyebrow">{d.title}</p>
        <h1>{title}</h1>
        {known === 'overzicht' && <p>{d.lead}</p>}
        {known === 'changelogs' && <p>{d.changelogsLead}</p>}
      </div>
      <DocText doc={doc} label={d.pages}>
        <ul>
          {DOC_PAGES.map((p) => <li key={p}><NavLink end to={docPath(p)}>{d.names[p]}</NavLink></li>)}
        </ul>
      </DocText>
    </div>
  );
}
