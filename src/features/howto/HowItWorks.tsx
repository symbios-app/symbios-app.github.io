// Hoe werkt het: in vier stappen, waar de gegevens vandaan komen, voor wie, en de tools.
import { Link } from 'react-router';
import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { Button } from '../../ui/components';
import { ToneChip } from '../../ui/tones';
import { TOOLS, toolPath } from '../tools/tools';

export default function HowItWorks() {
  const t = useMessages();
  const h = t.howto;
  useTitle(h.title);
  return (
    <div className="page howto">
      <div className="page-head">
        <h1>{h.title}</h1>
        <p className="lead">{h.lead}</p>
      </div>

      <section className="section" aria-labelledby="stappen">
        <h2 id="stappen" className="visually-hidden">{h.title}</h2>
        <ol className="features steps">
          {h.steps.map(([title, text]) => (
            <li key={title}>
              <h3>{title}</h3>
              <p className="muted">{text}</p>
            </li>
          ))}
        </ol>
        <div><Button to="/gebieden">{h.start}</Button></div>
      </section>

      <section className="section" aria-labelledby="tools">
        <h2 id="tools">{t.tools.title}</h2>
        <ul className="arealinks tools">
          {TOOLS.map((tool) => {
            const [title, text] = t.tools.items[tool.id];
            return <li key={tool.id}><Link to={toolPath(tool)}><ToneChip tone={tool.tone} glyph={tool.glyph} /><span>{title}</span><small>{text}</small></Link></li>;
          })}
        </ul>
      </section>

      <section className="section" aria-labelledby="gegevens">
        <h2 id="gegevens">{h.dataTitle}</h2>
        <p>{h.dataText}</p>
        <p><Link className="more" to="/bronnen">{h.dataLink}</Link></p>
      </section>

      <section className="section" aria-labelledby="voor-wie">
        <h2 id="voor-wie">{h.audienceTitle}</h2>
        <div className="audiences">
          {h.audiences.map(([title, text]) => (
            <div key={title}>
              <h3>{title}</h3>
              <p className="muted">{text}</p>
            </div>
          ))}
        </div>
        <p><Link className="more" to="/documentatie">{h.more}</Link></p>
      </section>
    </div>
  );
}
