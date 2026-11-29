import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { Button } from '../../ui/components';

export default function Home() {
  const t = useMessages();
  useTitle();
  const audiences = [
    [t.home.researchers, t.home.researchersText],
    [t.home.managers, t.home.managersText],
    [t.home.public, t.home.publicText],
  ];
  return (
    <div className="page">
      <div className="hero">
        <h1>{t.home.title}</h1>
        <p>{t.home.lead}</p>
        <div className="row">
          <Button to="/gebieden">{t.home.cta}</Button>
          <Button variant="secondary" to="/methodologie">{t.home.secondary}</Button>
        </div>
      </div>
      <section className="section" aria-labelledby="voor-wie">
        <h2 id="voor-wie">{t.home.audienceTitle}</h2>
        <div className="audiences">
          {audiences.map(([title, text]) => (
            <div key={title}>
              <h3>{title}</h3>
              <p className="muted">{text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
