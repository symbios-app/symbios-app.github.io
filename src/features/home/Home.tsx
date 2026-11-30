import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { useTitle } from '../../app/useTitle';
import { areaSummaries } from '../../data';
import { Button, ErrorState, Loading, SampleLabel } from '../../ui/components';
import AreaCard from '../areas/AreaCard';
import LazyMap from '../areas/LazyMap';

export default function Home() {
  const t = useMessages();
  const h = t.home;
  useTitle();
  const { data, error, loading, retry } = useAsync('areas', areaSummaries);
  const [highlight, setHighlight] = useState<string>();
  const featured = useMemo(() => data?.filter((s) => s.area.featured) ?? [], [data]);
  const audiences = [
    [h.researchers, h.researchersText],
    [h.managers, h.managersText],
    [h.public, h.publicText],
  ];

  return (
    <div className="page">
      <div className="hero">
        <div className="hero-text">
          <h1>{h.title}</h1>
          <p>{h.lead}</p>
          <div className="row">
            <Button to="/gebieden">{h.cta}</Button>
            <Button variant="secondary" to="/methodologie">{h.secondary}</Button>
          </div>
        </div>
        <section className="hero-map" aria-labelledby="kaart">
          <h2 id="kaart" className="visually-hidden">{h.mapTitle}</h2>
          {data ? <LazyMap items={featured} highlight={highlight} /> : <div className="map"><Loading /></div>}
          <SampleLabel />
        </section>
      </div>

      <section className="section" aria-labelledby="uitgelicht">
        <h2 id="uitgelicht">{h.featuredTitle}</h2>
        <SampleLabel />
        {error && <ErrorState message={error} onRetry={retry} />}
        {loading && <Loading lines={4} />}
        <ul className="cards">
          {featured.map((summary) => (
            <li key={summary.area.slug}><AreaCard summary={summary} onFocusArea={setHighlight} /></li>
          ))}
        </ul>
        <p><Link to="/gebieden">{h.allAreas}</Link></p>
      </section>

      <section className="section" aria-labelledby="functies">
        <h2 id="functies">{h.featuresTitle}</h2>
        <div className="audiences">
          {Object.values(h.features).map(([title, text]) => (
            <div key={title}>
              <h3>{title}</h3>
              <p className="muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="voor-wie">
        <h2 id="voor-wie">{h.audienceTitle}</h2>
        <div className="audiences">
          {audiences.map(([title, text]) => (
            <div key={title}>
              <h3>{title}</h3>
              <p className="muted">{text}</p>
            </div>
          ))}
        </div>
        <div><Button to="/gebieden">{h.cta}</Button></div>
      </section>
    </div>
  );
}
