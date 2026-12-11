import { Link } from 'react-router';
import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import type { SourceId } from '../../data/types';
import { SOURCES, VARIABLE_IDS, VARIABLES } from '../../data/variables';
import { ToneChip, type Tone } from '../../ui/tones';

/** Kleur per bron, naar het onderwerp waar ze vooral over gaat; kaartbronnen krijgen geen onderwerpkleur. */
const LOOK: Record<SourceId, [Tone | null, 'warm' | 'air' | 'water' | 'life' | 'earth' | 'map']> = {
  openmeteo: ['warm', 'warm'],
  cams: ['air', 'air'],
  luchtmeetnet: ['air', 'air'],
  bro: ['water', 'water'],
  gbif: ['life', 'life'],
  sentinel2: ['life', 'life'],
  soilgrids: ['earth', 'earth'],
  ellenberg: ['life', 'life'],
  bodemkaart: ['earth', 'earth'],
  habitattypen: ['life', 'life'],
  nnn: [null, 'map'],
  worldcover: ['life', 'life'],
  brp: [null, 'map'],
  rivmdepositie: ['air', 'air'],
  rws: ['water', 'water'],
  pdok: [null, 'map'],
  osm: [null, 'map'],
  wdpa: ['life', 'life'],
  hubeau: ['water', 'water'],
  usgs: ['water', 'water'],
  glofas: ['water', 'water'],
  gfw: ['life', 'life'],
  dem: ['earth', 'earth'],
  openaq: ['air', 'air'],
  firms: ['dry', 'warm'],
};

/** Bronnen: per bron wat ze levert, waar en hoe fijn, over welke periode, licentie, wat eruit komt en waar je op let. */
export default function Sources() {
  const t = useMessages();
  const a = t.about;
  useTitle(a.title);
  const ids = Object.keys(a.rows) as SourceId[];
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
      </div>

      <section className="section" aria-labelledby="databronnen">
        <h2 id="databronnen" className="visually-hidden">{a.sourcesTitle}</h2>
        <ul className="source-list">
          {ids.map((id) => {
            const [gives, caveat] = a.rows[id];
            const [where, period, resolution, licence] = a.facts[id];
            const facts = ([[a.where, where], [a.period, period], [a.resolution, resolution], [a.licence, licence]] as const)
              .filter((fact): fact is readonly [string, string] => fact[1] !== null);
            // Wat er in Symbios uit deze bron komt, rechtstreeks uit de lijst met meetwaarden.
            const measures = VARIABLE_IDS.filter((v) => VARIABLES[v].source === id);
            const [tone, glyph] = LOOK[id];
            return (
              <li key={id} className="source-card">
                <div className="source-head">
                  <ToneChip tone={tone} glyph={glyph} size="l" />
                  <h3 id={`bron-${id}`}>
                    <a href={SOURCES[id].url} target="_blank" rel="noreferrer">
                      {SOURCES[id].name}
                      <span className="visually-hidden"> {a.newWindow}</span>
                      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5.5 10.5 11 5M6 5h5v5" /></svg>
                    </a>
                  </h3>
                </div>
                <p>{gives}</p>
                <dl className="source-facts">
                  {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                </dl>
                {measures.length > 0 && (
                  <div className="source-uses">
                    <p className="source-label" id={`gebruik-${id}`}>{a.inSymbios}</p>
                    <ul className="source-measures" aria-labelledby={`gebruik-${id}`}>
                      {measures.map((v) => <li key={v}>{t.variables[v].name}</li>)}
                    </ul>
                  </div>
                )}
                <p className="source-caveat"><strong>{a.caveat}:</strong> {caveat}</p>
              </li>
            );
          })}
        </ul>
        <p className="muted source-note">{a.copernicus}</p>
      </section>

      <section className="section" aria-labelledby="betrouwbaarheid">
        <h2 id="betrouwbaarheid">{a.reliabilityTitle}</h2>
        <p>{a.reliability}</p>
        <ol className="source-tiers">
          {([t.data.tier1, t.data.tier2, t.data.tier3]).map((tier, i) => <li key={tier}><span aria-hidden="true">{i + 1}</span>{tier}</li>)}
        </ol>
      </section>

      <section className="section" aria-labelledby="rekenen">
        <h2 id="rekenen">{a.methodTitle}</h2>
        <p className="muted">{a.methodLead}</p>
        <ul className="arealinks fill">
          {a.method.map(([title, about, hash]) => (
            <li key={title}><Link to={`/documentatie/berekeningen${hash}`}><span>{title}</span><small>{about}</small></Link></li>
          ))}
        </ul>
      </section>

      {text(a.limitsTitle, 'ontbreekt', a.missing)}
      <section className="section" aria-labelledby="privacy">
        <h2 id="privacy">{a.privacyTitle}</h2>
        <p>{a.privacy}</p>
      </section>
    </div>
  );
}
