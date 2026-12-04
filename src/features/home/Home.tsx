import { Link, useNavigate } from 'react-router';
import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { areaPath, naturaRef, pointRef, type Place } from '../../data/areas';
import { useFollowedAreas } from '../../data/items';
import { useRef } from 'react';
import { Button } from '../../ui/components';
import { ToneChip, type Tone } from '../../ui/tones';
import PlaceSearch from '../explore/PlaceSearch';
import HeroLandscape from './HeroLandscape';

/** Bekende gebieden als startpunt; alle andere zijn net zo goed te bekijken. */
const FEATURED = [
  'Kampina & Oisterwijkse Vennen', 'Veluwe', 'Biesbosch', 'Weerribben', 'Dwingelderveld',
  'Loonse en Drunense Duinen & Leemkuilen', 'Groote Peel', 'Naardermeer',
];

/** Hoogtelijnen als achtergrond van de nachtband: getekend, geen gegevens. Vast patroon, dus elke keer gelijk. */
function contourPaths() {
  const paths: { d: string; opacity: number }[] = [];
  const [cx, cy] = [880, 70];
  for (let k = 1; k <= 14; k++) {
    const points: string[] = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const wobble = 1 + 0.09 * Math.sin(3 * a + k * 0.45) + 0.05 * Math.sin(5 * a - k * 0.8) + 0.025 * Math.sin(9 * a + k * 1.3);
      const r = 46 * k * wobble;
      points.push(`${(cx + r * Math.cos(a) * 1.35).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
    }
    paths.push({ d: `M${points.join('L')}Z`, opacity: Math.max(0.05, 0.3 - k * 0.018) });
  }
  return paths;
}
const CONTOURS = contourPaths();

/** Pictogram en kleur per functie op de startpagina, in dezelfde volgorde als de teksten. */
const FEATURE_ICONS: [Tone, 'score' | 'life' | 'water' | 'manage'][] = [['air', 'score'], ['life', 'life'], ['water', 'water'], ['warm', 'manage']];

/** Een zacht licht dat de muis volgt over de nachtband (alleen met een muis, en zonder "minder beweging"). */
function useSpotlight() {
  const ref = useRef<HTMLElement>(null);
  const frame = useRef(0);
  const move = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left, e.clientY - box.top];
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      ref.current?.style.setProperty('--mx', `${x}px`);
      ref.current?.style.setProperty('--my', `${y}px`);
    });
  };
  return { ref, onPointerMove: move };
}

export default function Home() {
  const t = useMessages();
  const h = t.home;
  const navigate = useNavigate();
  const list = useFollowedAreas();
  useTitle();
  const audiences = [[h.researchers, h.researchersText], [h.managers, h.managersText], [h.public, h.publicText]];
  const spotlight = useSpotlight();

  return (
    <div className="page home">
      <section className="hero" aria-labelledby="start-titel" {...spotlight}>
        <svg className="hero-contours" viewBox="0 0 1200 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {CONTOURS.map((c) => <path key={c.d.length + c.opacity} d={c.d} strokeOpacity={c.opacity} />)}
        </svg>
        <p className="eyebrow">{h.eyebrow}</p>
        <h1 id="start-titel">{h.title}</h1>
        <p className="lead">{h.lead}</p>
        <div className="hero-search">
          <PlaceSearch onPlace={(p: Place) => navigate(areaPath(pointRef(p.lat, p.lon, p.radius ?? 1000), p.name))} />
        </div>
        <div className="hero-actions">
          <Button to="/gebieden">{h.cta}</Button>
          <Link className="more" to="/methodologie">{h.secondary}</Link>
        </div>
        <HeroLandscape />
      </section>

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

      <section className="closing" aria-labelledby="beginnen">
        <h2 id="beginnen">{h.closingTitle}</h2>
        <p>{h.closingText}</p>
        <Button to="/gebieden">{h.cta}</Button>
      </section>
    </div>
  );
}
