import { Link, useNavigate } from 'react-router';
import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { areaPath, naturaRef, pointRef, type Place } from '../../data/areas';
import { useFollowedAreas } from '../../data/items';
import { Button, StaffGauge } from '../../ui/components';
import PlaceSearch from '../explore/PlaceSearch';

/** Bekende gebieden als startpunt; alle andere zijn net zo goed te bekijken. */
const FEATURED = [
  'Kampina & Oisterwijkse Vennen', 'Veluwe', 'Biesbosch', 'Weerribben', 'Dwingelderveld',
  'Loonse en Drunense Duinen & Leemkuilen', 'Groote Peel', 'Naardermeer',
];

export default function Home() {
  const t = useMessages();
  const h = t.home;
  const navigate = useNavigate();
  const list = useFollowedAreas();
  useTitle();
  const audiences = [[h.researchers, h.researchersText], [h.managers, h.managersText], [h.public, h.publicText]];

  return (
    <div className="page">
      <div className="hero">
        <div className="hero-text">
          <h1>{h.title}</h1>
          <p>{h.lead}</p>
          <div className="hero-search">
            <PlaceSearch onPlace={(p: Place) => navigate(areaPath(pointRef(p.lat, p.lon, 1000), p.name))} />
          </div>
          <div className="row">
            <Button to="/gebieden" className="button-accent">{h.cta}</Button>
            <Button variant="ghost" to="/methodologie">{h.secondary}</Button>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          {/* Alleen de schalen, zonder wijzer: op de startpagina is nog niets gemeten. */}
          {(['air', 'water', 'soil', 'climate'] as const).map((theme) => (
            <div key={theme}>
              <span>{t.themes[theme]}</span>
              <StaffGauge score={null} />
            </div>
          ))}
        </div>
      </div>

      {list.length > 0 && (
        <section className="section" aria-labelledby="volglijst">
          <h2 id="volglijst">{t.explore.followed}</h2>
          <ul className="arealinks">
            {list.map((a) => <li key={a.ref}><Link to={areaPath(a.ref, a.name)}><span>{a.name}</span></Link></li>)}
          </ul>
        </section>
      )}

      <section className="section" aria-labelledby="uitgelicht">
        <h2 id="uitgelicht">{h.featuredTitle}</h2>
        <ul className="arealinks">
          {FEATURED.map((name) => (
            <li key={name}><Link to={areaPath(naturaRef(name))}><span>{name}</span><small>{t.kinds.natura2000}</small></Link></li>
          ))}
        </ul>
        <p><Link to="/gebieden">{t.explore.all}</Link></p>
      </section>

      <section className="section" aria-labelledby="functies">
        <h2 id="functies">{h.featuresTitle}</h2>
        <div className="features">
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
