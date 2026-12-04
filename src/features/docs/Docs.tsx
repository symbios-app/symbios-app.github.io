// De documentatie uit docs/nl en docs/en als pagina's op de site. De Markdown-bestanden zijn de bron; deze pagina
// leest ze in de gekozen taal en zet links tussen de bestanden om naar adressen op de site.
import { useEffect, useMemo } from 'react';
import { NavLink, useLocation, useParams } from 'react-router';
import { useMessages, usePreferences } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { useTitle } from '../../app/useTitle';
import type { Lang } from '../../i18n';
import { ErrorState, Loading } from '../../ui/components';
import { NotFound } from '../misc/NotFound';
import { Markdown, parseMarkdown, type Block, type Resolve } from './markdown';

export const DOC_PAGES = ['overzicht', 'gebruik', 'gegevens', 'berekeningen', 'ontwikkelen', 'api'] as const;
export type DocPage = (typeof DOC_PAGES)[number];

/** Welk bestand bij welke pagina hoort, per taal. */
export const DOC_FILES: Record<Lang, Record<DocPage, string>> = {
  nl: { overzicht: 'README', gebruik: 'gebruik', gegevens: 'gegevens', berekeningen: 'berekeningen', ontwikkelen: 'ontwikkelen', api: 'api' },
  en: { overzicht: 'README', gebruik: 'usage', gegevens: 'data', berekeningen: 'calculations', ontwikkelen: 'development', api: 'api' },
};

const SOURCES = import.meta.glob<string>(['../../../docs/nl/*.md', '../../../docs/en/*.md'], { query: '?raw', import: 'default' });
const fileOf = (lang: Lang, page: DocPage) => `docs/${lang}/${DOC_FILES[lang][page]}.md`;
export const docPath = (page: DocPage) => (page === 'overzicht' ? '/documentatie' : `/documentatie/${page}`);

/** Links in de documentatie: naar een ander bestand (wordt een pagina op de site), een anker, de site of buiten. */
export function resolveFor(lang: Lang): Resolve {
  const byFile = new Map(DOC_PAGES.map((page) => [`${DOC_FILES[lang][page]}.md`, page]));
  return (href) => {
    if (/^https?:\/\//.test(href)) return { kind: 'external', href };
    if (href.startsWith('#')) return { kind: 'anchor', href };
    if (href.startsWith('/')) return { kind: 'internal', to: href };
    const [file, hash] = href.split('#');
    const page = byFile.get(file);
    return page ? { kind: 'internal', to: `${docPath(page)}${hash ? `#${hash}` : ''}` } : { kind: 'text' };
  };
}

type Heading = Extract<Block, { type: 'heading' }>;

export default function Docs() {
  const t = useMessages();
  const d = t.docs;
  const { lang } = usePreferences();
  const { page = 'overzicht' } = useParams();
  const { hash } = useLocation();
  const known = (DOC_PAGES as readonly string[]).includes(page) ? (page as DocPage) : null;
  const file = known ? fileOf(lang, known) : '';
  const { data, error, loading, retry } = useAsync(file, () => SOURCES[`../../../${file}`]?.() ?? Promise.reject(new Error(file)));
  const blocks = useMemo(() => (data ? parseMarkdown(data) : []), [data]);
  const title = blocks.find((b): b is Heading => b.type === 'heading' && b.level === 1)?.text ?? (known ? d.names[known] : d.title);
  const contents = blocks.filter((b): b is Heading => b.type === 'heading' && b.level === 2);
  const resolve = useMemo(() => resolveFor(lang), [lang]);
  useTitle(known === 'overzicht' ? d.title : `${title} – ${d.title}`);

  // Een link naar een kop op een andere pagina: daarheen zodra de tekst er staat.
  useEffect(() => {
    if (!data || !hash) return;
    const target = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (target && 'scrollIntoView' in target) target.scrollIntoView();
  }, [data, hash]);

  if (!known) return <NotFound />;
  return (
    <div className="page docs">
      <div className="page-head">
        <p className="eyebrow">{d.title}</p>
        <h1>{title}</h1>
        {known === 'overzicht' && <p>{d.lead}</p>}
      </div>
      <div className="docs-layout">
        <nav className="docs-nav" aria-label={d.pages}>
          <ul>
            {DOC_PAGES.map((p) => <li key={p}><NavLink end to={docPath(p)}>{d.names[p]}</NavLink></li>)}
          </ul>
          {contents.length > 2 && (
            <>
              <p className="docs-nav-title" id="op-deze-pagina">{d.onPage}</p>
              <ul aria-labelledby="op-deze-pagina">
                {contents.map((h) => <li key={h.id}><a href={`#${h.id}`}>{h.text.replace(/[`*]/g, '')}</a></li>)}
              </ul>
            </>
          )}
        </nav>
        <article className="doc">
          {loading ? <Loading lines={8} />
            : error ? <ErrorState message={error} onRetry={retry} />
              : <Markdown blocks={blocks} resolve={resolve} skipTitle />}
          <p className="doc-file muted">{d.file(fileOf(lang, known))}</p>
        </article>
      </div>
    </div>
  );
}
