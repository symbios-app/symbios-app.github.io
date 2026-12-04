import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { Link } from 'react-router';
import type { SourceId } from '../../data/types';
import { SOURCES } from '../../data/variables';
import { DataTable } from '../../ui/components';

export default function Methodology() {
  const t = useMessages();
  const a = t.about;
  useTitle(a.title);
  const sources = Object.keys(a.rows) as SourceId[];
  const text = (title: string, id: string, paragraphs: string[]) => (
    <section className="section" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul className="prose">{paragraphs.map((p) => <li key={p}>{p}</li>)}</ul>
    </section>
  );
  return (
    <div className="page">
      <div className="page-head">
        <h1>{a.title}</h1>
        <p className="muted">{a.lead}</p>
        <p><Link to="/documentatie/berekeningen">{a.more}</Link></p>
      </div>
      <section className="section" aria-labelledby="bronnen">
        <h2 id="bronnen">{a.sourcesTitle}</h2>
        <DataTable
          stack
          caption={a.sourcesTitle}
          rows={sources}
          rowKey={(id) => id}
          columns={[
            { key: 'source', label: a.source, render: (id) => <a href={SOURCES[id].url} target="_blank" rel="noreferrer">{SOURCES[id].name}</a> },
            { key: 'gives', label: a.gives, render: (id) => a.rows[id as keyof typeof a.rows][0] },
            { key: 'limits', label: a.limits, render: (id) => a.rows[id as keyof typeof a.rows][1] },
            { key: 'licence', label: a.licence, render: (id) => SOURCES[id].licence },
          ]}
        />
      </section>
      {text(a.scoreTitle, 'score', a.score)}
      {text(a.forecastTitle, 'voorspellen', a.forecast)}
      {text(a.limitsTitle, 'ontbreekt', a.missing)}
      <section className="section" aria-labelledby="privacy">
        <h2 id="privacy">{a.privacyTitle}</h2>
        <p>{a.privacy}</p>
      </section>
    </div>
  );
}
