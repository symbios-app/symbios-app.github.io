// Een kleine Markdown-lezer voor de documentatie in docs/: koppen, alinea's, lijsten (één niveau dieper), tabellen,
// codeblokken, citaten, en in de tekst `code`, **vet**, *schuin* en [links](…). Bouwt React-elementen, nooit losse HTML.
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router';

type Item = { text: string; children: Item[] };
export type Block =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string; id: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: Item[] }
  | { type: 'code'; text: string }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'quote'; text: string };

/** Een anker voor een kop, zoals GitHub dat maakt: kleine letters, zonder accenten, spaties als streepjes. */
export const slug = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  .replace(/[`*]/g, '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');

const cells = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const LIST = /^(\s*)([-*]|\d+\.)\s+(.*)$/;

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  const seen = new Map<string, number>();
  const unique = (id: string) => {
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return n ? `${id}-${n}` : id;
  };
  let i = 0;
  const startsBlock = (line: string) => /^(#{1,4}\s|```|>|\||<!--)/.test(line) || LIST.test(line);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    // Een opmerking (<!-- … -->) is voor wie het bestand leest, niet voor op de site.
    if (line.startsWith('<!--')) {
      while (i < lines.length && !lines[i].includes('-->')) i++;
      i++;
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const text = heading[2].trim();
      blocks.push({ type: 'heading', level: heading[1].length as 1 | 2 | 3 | 4, text, id: unique(slug(text)) });
      i++;
      continue;
    }
    if (line.startsWith('```')) {
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) body.push(lines[i]);
      blocks.push({ type: 'code', text: body.join('\n') });
      i++;
      continue;
    }
    if (line.startsWith('|') && /^\|?\s*:?-{3,}/.test(lines[i + 1] ?? '')) {
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].trim().startsWith('|'); i++) rows.push(cells(lines[i]));
      blocks.push({ type: 'table', head, rows });
      continue;
    }
    if (line.startsWith('>')) {
      const body: string[] = [];
      for (; i < lines.length && lines[i].startsWith('>'); i++) body.push(lines[i].replace(/^>\s?/, ''));
      blocks.push({ type: 'quote', text: body.join(' ') });
      continue;
    }
    const first = LIST.exec(line);
    if (first) {
      const ordered = /\d/.test(first[2]);
      const items: Item[] = [];
      const base = first[1].length;
      for (; i < lines.length; i++) {
        const current = lines[i];
        if (!current.trim()) {
          // Een lege regel sluit de lijst, tenzij er nog een punt van dezelfde lijst volgt (of een dieper punt).
          const next = LIST.exec(lines[i + 1] ?? '');
          if (next && (next[1].length > base + 1 || (next[1].length >= base && /\d/.test(next[2]) === ordered))) continue;
          break;
        }
        const match = LIST.exec(current);
        if (match && match[1].length <= base + 1) items.push({ text: match[3], children: [] });
        else if (match && items.length) {
          // Dieper ingesprongen: onder het vorige punt (en nog dieper onder het laatste kind).
          const parent = items.at(-1)!;
          const deep = match[1].length >= base + 4 && parent.children.length ? parent.children.at(-1)! : parent;
          deep.children.push({ text: match[3], children: [] });
        } else if (/^\s+\S/.test(current) && items.length) {
          // Een vervolgregel hoort bij het laatste punt.
          const last = items.at(-1)!;
          const target = last.children.length ? lastLeaf(last) : last;
          target.text += ` ${current.trim()}`;
        } else break;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }
    const body: string[] = [];
    for (; i < lines.length && lines[i].trim() && !startsBlock(lines[i]); i++) body.push(lines[i].trim());
    blocks.push({ type: 'paragraph', text: body.join(' ') });
  }
  return blocks;
}

const lastLeaf = (item: Item): Item => (item.children.length ? lastLeaf(item.children.at(-1)!) : item);

/** Waar een link heen gaat: een andere pagina van de documentatie, een pagina van de site, of buiten de site. */
export type Resolve = (href: string) =>
  | { kind: 'internal'; to: string } | { kind: 'external'; href: string } | { kind: 'anchor'; href: string } | { kind: 'text' };

function inline(text: string, resolve: Resolve): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index! > last) out.push(text.slice(last, match.index));
    const key = out.length;
    if (match[1] !== undefined) out.push(<code key={key}>{match[1]}</code>);
    else if (match[2] !== undefined) out.push(<strong key={key}>{inline(match[2], resolve)}</strong>);
    else if (match[3] !== undefined) out.push(<em key={key}>{inline(match[3], resolve)}</em>);
    else {
      const target = resolve(match[5]);
      const label = inline(match[4], resolve);
      out.push(target.kind === 'text' ? <span key={key}>{label}</span>
        : target.kind === 'internal' ? <Link key={key} to={target.to}>{label}</Link>
        : target.kind === 'anchor' ? <a key={key} href={target.href}>{label}</a>
          : <a key={key} href={target.href} target="_blank" rel="noreferrer">{label}</a>);
    }
    last = match.index! + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function List({ items, ordered, resolve }: { items: Item[]; ordered: boolean; resolve: Resolve }) {
  const Tag = ordered ? 'ol' : 'ul';
  return (
    <Tag>
      {items.map((item, i) => (
        <li key={i}>
          {inline(item.text, resolve)}
          {item.children.length > 0 && <List items={item.children} ordered={false} resolve={resolve} />}
        </li>
      ))}
    </Tag>
  );
}

/** De blokken als React-elementen. De eerste kop (h1) laat de pagina zelf zien; `skipTitle` slaat hem over. */
export function Markdown({ blocks, resolve, skipTitle = false }: { blocks: Block[]; resolve: Resolve; skipTitle?: boolean }) {
  return (
    <>
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'heading': {
            if (skipTitle && block.level === 1) return null;
            const Tag = `h${block.level}` as 'h1' | 'h2' | 'h3' | 'h4';
            return <Tag key={i} id={block.id}>{inline(block.text, resolve)}</Tag>;
          }
          case 'paragraph': return <p key={i}>{inline(block.text, resolve)}</p>;
          case 'quote': return <blockquote key={i}>{inline(block.text, resolve)}</blockquote>;
          // Codeblokken en tabellen kunnen zijwaarts schuiven; met het toetsenbord moet je erbij kunnen (WCAG 2.1.1).
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          case 'code': return <pre key={i} tabIndex={0}><code>{block.text}</code></pre>;
          case 'list': return <List key={i} items={block.items} ordered={block.ordered} resolve={resolve} />;
          case 'table': return (
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            <div key={i} className="doc-table" tabIndex={0} role="region" aria-label={block.head.join(', ')}>
              <table>
                <thead><tr>{block.head.map((h, c) => <th key={c} scope="col">{inline(h, resolve)}</th>)}</tr></thead>
                <tbody>
                  {block.rows.map((row, r) => (
                    <tr key={r}>{row.map((cell, c) => <td key={c}>{inline(cell, resolve)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
          default: return <Fragment key={i} />;
        }
      })}
    </>
  );
}
