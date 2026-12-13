import { Link } from 'react-router';
import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { Button } from '../../ui/components';
import { ToneChip, type Tone } from '../../ui/tones';

/** Eén kleur per uitgangspunt, uit de onderwerpkleuren van de site. */
const VALUE_TONES: Tone[] = ['life', 'water', 'earth', 'air'];

/** Over ons: waarom Symbios bestaat, waar het voor staat en voor wie het is. Alleen wat waar is, geen verzonnen team. */
export default function AboutUs() {
  const t = useMessages();
  const a = t.aboutUs;
  useTitle(a.title);

  return (
    <div className="page about-us">
      {/* De vallei met de Matterhorn en de walvis: alleen sfeer, daarom een lege alt. */}
      <div className="about-art">
        <picture>
          <source type="image/webp" srcSet="/home/valley-960.webp 960w, /home/valley-1448.webp 1448w" sizes="(min-width: 80rem) 76rem, 100vw" />
          <img src="/home/valley-960.jpg" srcSet="/home/valley-960.jpg 960w, /home/valley-1448.jpg 1448w" sizes="(min-width: 80rem) 76rem, 100vw"
            alt="" width="1448" height="1086" decoding="async" />
        </picture>
      </div>
      <div className="page-head">
        <p className="tagline" lang="en">{a.tagline}</p>
        <h1>{a.title}</h1>
        <p>{a.lead}</p>
      </div>

      <section className="section about-why" aria-labelledby="waarom">
        <h2 id="waarom">{a.whyTitle}</h2>
        {a.why.map((text) => <p key={text}>{text}</p>)}
      </section>

      <section className="section" aria-labelledby="waarden">
        <h2 id="waarden">{a.valuesTitle}</h2>
        <ul className="about-values">
          {a.values.map(([title, text], i) => (
            <li key={title}>
              <ToneChip tone={VALUE_TONES[i % VALUE_TONES.length]} />
              <h3>{title}</h3>
              <p className="muted">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="section about-why" aria-labelledby="voor-wie-over">
        <h2 id="voor-wie-over">{a.forWhomTitle}</h2>
        <p>{a.forWhom}</p>
      </section>

      <section className="section" aria-labelledby="verder">
        <h2 id="verder">{a.moreTitle}</h2>
        <div className="row">
          <Button to="/gebieden">{a.start}</Button>
          <Link className="more" to="/bronnen">{a.sources}</Link>
          <Link className="more" to="/documentatie">{a.docs}</Link>
        </div>
      </section>
    </div>
  );
}
