// Eén tool: eerst een plek kiezen, dan naar de juiste plek in het dashboard (of, bij Excel, de export hier).
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useState } from 'react';
import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { naturaRef, pointRef, type Place } from '../../data/areas';
import { useFollowedAreas } from '../../data/items';
import { ToneChip } from '../../ui/tones';
import PlaceSearch from '../explore/PlaceSearch';
import { FEATURED } from '../explore/featured';
import { NotFound } from '../misc/NotFound';
import ExcelTool from './ExcelTool';
import { toolById } from './tools';

/** Een plek kiezen: zoeken, je volglijst of een bekend gebied. */
export function ChoosePlace({ onChoose }: { onChoose: (ref: string, name?: string) => void }) {
  const t = useMessages();
  const list = useFollowedAreas();
  const choice = (ref: string, name: string, small?: string) => (
    <li key={ref}><button type="button" onClick={() => onChoose(ref, name)}><span>{name}</span>{small && <small>{small}</small>}</button></li>
  );
  return (
    <section className="section" aria-labelledby="kies-plek">
      <h2 id="kies-plek">{t.tools.choose}</h2>
      <p className="muted">{t.tools.chooseHint}</p>
      <div className="tool-search">
        <PlaceSearch placeholder={t.home.searchHint} onArea={(ref) => onChoose(ref)}
          onPlace={(p: Place) => onChoose(pointRef(p.lat, p.lon, p.radius ?? 1000), p.name)} />
      </div>
      {list.length > 0 && (
        <>
          <h3>{t.explore.followed}</h3>
          <ul className="arealinks">{list.map((a) => choice(a.ref, a.name))}</ul>
        </>
      )}
      <h3>{t.tools.featured}</h3>
      <ul className="arealinks">{FEATURED.map((name) => choice(naturaRef(name), name, t.kinds.natura2000))}</ul>
    </section>
  );
}

export default function ToolPage() {
  const { tool: id } = useParams();
  const tool = toolById(id);
  const t = useMessages();
  const navigate = useNavigate();
  const [place, setPlace] = useState<{ ref: string; name?: string } | null>(null);
  const [title, text] = tool ? t.tools.items[tool.id] : [t.tools.unknown, ''];
  useTitle(title);
  if (!tool) return <NotFound />;
  if (tool.direct) return <Navigate to={tool.direct} replace />;

  return (
    <div className="page tool-page">
      <div className="page-head">
        <Link className="more back" to="/#tools">{t.tools.all}</Link>
        <h1 className="tool-title"><ToneChip tone={tool.tone} glyph={tool.glyph} size="l" />{title}</h1>
        <p className="lead">{text}</p>
      </div>
      {tool.id === 'excel'
        ? place ? <ExcelTool place={place} onOther={() => setPlace(null)} /> : <ChoosePlace onChoose={(ref, name) => setPlace({ ref, name })} />
        : <ChoosePlace onChoose={(ref, name) => navigate(tool.target!(ref, name))} />}
    </div>
  );
}
