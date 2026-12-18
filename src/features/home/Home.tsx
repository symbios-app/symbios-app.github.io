import { Link, useNavigate } from 'react-router';
import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { areaPath, boxText, isLarge, pointRef, type Place } from '../../data/areas';
import type { ReactNode } from 'react';
import { Button } from '../../ui/components';
import { ToneChip } from '../../ui/tones';
import PlaceSearch from '../explore/PlaceSearch';
import { TOOL_GROUPS, toolById, toolPath } from '../tools/tools';

/** Eén grondlaag onder de vallei: hoe verder je scrolt, hoe dieper. De laagnaam is versiering. */
function Stratum({ kind, label, children }: { kind: 'roots' | 'topsoil' | 'subsoil' | 'water'; label: string; children: ReactNode }) {
  return (
    <div className={`stratum stratum-${kind}`}>
      <p className="stratum-label" aria-hidden="true">{label}</p>
      {children}
    </div>
  );
}

const LAYERS = ['roots', 'topsoil', 'subsoil', 'water'] as const;

export default function Home() {
  const t = useMessages();
  const h = t.home;
  const navigate = useNavigate();
  useTitle();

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
        <div className="hero-bar">
          <div className="hero-search">
            {/* Een land of provincie opent op de kaart van Verkennen, met de natuurgebieden daar; een plaats als plek. */}
            <PlaceSearch placeholder={h.searchHint} largeOnMap onPlace={(p: Place) => navigate(isLarge(p) && p.extent
              ? `/gebieden?kader=${boxText(p.extent)}`
              : areaPath(pointRef(p.lat, p.lon, p.radius ?? 1000), p.name))} />
          </div>
          {/* Op een smal scherm een ronde pijl; de tekst blijft de naam van de knop. */}
          <Button to="/gebieden" className="hero-cta">
            <span className="hero-cta-text">{h.cta}</span>
            <svg className="hero-cta-icon" aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 10h11M10.5 5l5 5-5 5" />
            </svg>
          </Button>
        </div>
        <p className="hero-lead">{h.lead}</p>
        <Link className="more" to="/hoe-werkt-het">{h.secondary}</Link>
      </section>

      {/* Onder de grond: de tools, per laag een groep. */}
      <div className="underground" id="tools">
        {TOOL_GROUPS.map((group, i) => (
          <Stratum key={group.id} kind={LAYERS[i]} label={h.layers[LAYERS[i]]}>
            <section className="section" aria-labelledby={`tools-${group.id}`}>
              {i === 0 && <p className="tools-lead">{t.tools.lead}</p>}
              <h2 id={`tools-${group.id}`}>{t.tools.groups[group.id]}</h2>
              <ul className="arealinks tools">
                {group.tools.map((id) => {
                  const tool = toolById(id)!;
                  const [title, text] = t.tools.items[id];
                  return (
                    <li key={id}>
                      <Link to={toolPath(tool)}><ToneChip tone={tool.tone} glyph={tool.glyph} /><span>{title}</span><small>{text}</small></Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          </Stratum>
        ))}
      </div>
    </div>
  );
}
