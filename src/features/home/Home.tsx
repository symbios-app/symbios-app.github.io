import { Link, useNavigate } from 'react-router';
import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { areaPath, naturaRef, pointRef, type Place } from '../../data/areas';
import { useFollowedAreas } from '../../data/items';
import type { ReactNode } from 'react';
import { Button } from '../../ui/components';
import { ToneChip, type Tone } from '../../ui/tones';
import PlaceSearch from '../explore/PlaceSearch';

/** Bekende gebieden als startpunt; alle andere zijn net zo goed te bekijken. */
const FEATURED = [
  'Kampina & Oisterwijkse Vennen', 'Veluwe', 'Biesbosch', 'Weerribben', 'Dwingelderveld',
  'Loonse en Drunense Duinen & Leemkuilen', 'Groote Peel', 'Naardermeer',
];

/** Pictogram en kleur per functie op de startpagina, in dezelfde volgorde als de teksten. */
const FEATURE_ICONS: [Tone, 'score' | 'life' | 'water' | 'manage'][] = [['air', 'score'], ['life', 'life'], ['water', 'water'], ['warm', 'manage']];

/** Eén grondlaag onder de vallei: hoe verder je scrolt, hoe dieper. De laagnaam is versiering. */
function Stratum({ kind, label, children }: { kind: 'roots' | 'topsoil' | 'subsoil' | 'water'; label: string; children: ReactNode }) {
  return (
    <div className={`stratum stratum-${kind}`}>
      <p className="stratum-label" aria-hidden="true">{label}</p>
      {children}
    </div>
  );
}

export default function Home() {
  const t = useMessages();
  const h = t.home;
  const navigate = useNavigate();
  const list = useFollowedAreas();
  useTitle();
  const audiences = [[h.researchers, h.researchersText], [h.managers, h.managersText], [h.public, h.publicText]];

  return (
    <div className="page home">
      <section className="hero" aria-labelledby="start-titel">
        {/* De vallei: alleen sfeer (geen gegevens), daarom een lege alt. */}
        <picture className="hero-art">
          <source type="image/webp" srcSet="/home/valley-960.webp 960w, /home/valley-1448.webp 1448w" sizes="100vw" />
          <img src="/home/valley-1448.jpg" srcSet="/home/valley-960.jpg 960w, /home/valley-1448.jpg 1448w" sizes="100vw"
            alt="" width="1448" height="1086" fetchPriority="high" decoding="async" />
        </picture>
        <p className="eyebrow">{h.eyebrow}</p>
        <h1 id="start-titel">{h.title}</h1>
        <p className="lead">{h.lead}</p>
        <div className="hero-bar">
          <div className="hero-search">
            <PlaceSearch placeholder={h.searchHint} onPlace={(p: Place) => navigate(areaPath(pointRef(p.lat, p.lon, p.radius ?? 1000), p.name))} />
          </div>
          {/* Op een smal scherm een ronde pijl; de tekst blijft de naam van de knop. */}
          <Button to="/gebieden" className="hero-cta">
            <span className="hero-cta-text">{h.cta}</span>
            <svg className="hero-cta-icon" aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 10h11M10.5 5l5 5-5 5" />
            </svg>
          </Button>
        </div>
        <Link className="more" to="/methodologie">{h.secondary}</Link>
      </section>

      <div className="underground">
        <Stratum kind="roots" label={h.layers.roots}>
          {list.length > 0 && (
            <section className="section" aria-labelledby="volglijst">
              <h2 id="volglijst">{t.explore.followed}</h2>
              <ul className="arealinks">
                {list.map((a) => <li key={a.ref}><Link to={areaPath(a.ref, a.name)}><span>{a.name}</span></Link></li>)}
              </ul>
            </section>
          )}

          <section className="section" aria-labelledby="uitgelicht">
            <div className="section-head">
              <h2 id="uitgelicht">{h.featuredTitle}</h2>
              <Link className="more" to="/gebieden">{t.explore.all}</Link>
            </div>
            <ul className="arealinks">
              {FEATURED.map((name) => (
                <li key={name}><Link to={areaPath(naturaRef(name))}><ToneChip tone="life" /><span>{name}</span><small>{t.kinds.natura2000}</small></Link></li>
              ))}
            </ul>
          </section>
        </Stratum>

        <Stratum kind="topsoil" label={h.layers.topsoil}>
          <section className="section" aria-labelledby="functies">
            <h2 id="functies">{h.featuresTitle}</h2>
            <div className="features">
              {Object.values(h.features).map(([title, text], i) => (
                <div key={title}>
                  <ToneChip tone={FEATURE_ICONS[i][0]} glyph={FEATURE_ICONS[i][1]} size="l" />
                  <h3>{title}</h3>
                  <p className="muted">{text}</p>
                </div>
              ))}
            </div>
          </section>
        </Stratum>

        <Stratum kind="subsoil" label={h.layers.subsoil}>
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
          </section>
        </Stratum>

        <Stratum kind="water" label={h.layers.water}>
          <section className="closing" aria-labelledby="beginnen">
            <h2 id="beginnen">{h.closingTitle}</h2>
            <p>{h.closingText}</p>
            <Button to="/gebieden">{h.cta}</Button>
          </section>
        </Stratum>
      </div>
    </div>
  );
}
