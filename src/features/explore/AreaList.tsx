import { useState } from 'react';
import { Link } from 'react-router';
import { useMessages } from '../../app/preferences';
import { NATURA_NAMES, PARK_NAMES, areaPath, naturaRef, parkRef } from '../../data/areas';
import { Button, Select } from '../../ui/components';
import { plain } from '../../data/areas';

const ALL = [
  ...NATURA_NAMES.map((name) => ({ name, ref: naturaRef(name), kind: 'natura2000' as const })),
  ...PARK_NAMES.map((name) => ({ name, ref: parkRef(name), kind: 'park' as const })),
].sort((a, b) => a.name.localeCompare(b.name, 'nl'));

const PAGE = 24;

export default function AreaList({ filter, kind, onFilter, onKind }: {
  filter: string; kind: '' | 'natura2000' | 'park'; onFilter: (v: string) => void; onKind: (v: '' | 'natura2000' | 'park') => void;
}) {
  const t = useMessages();
  const [shown, setShown] = useState(PAGE);
  const found = ALL.filter((a) => (!kind || a.kind === kind) && plain(a.name).includes(plain(filter.trim())));
  return (
    <section className="section" aria-labelledby="alle-gebieden">
      <h2 id="alle-gebieden">{t.explore.all}</h2>
      <div className="row">
        <label className="field">
          <span>{t.explore.filter}</span>
          <input className="input" type="search" value={filter} onChange={(e) => { onFilter(e.target.value); setShown(PAGE); }} />
        </label>
        <Select label={t.explore.kind} value={kind} onChange={(v) => { onKind(v); setShown(PAGE); }}
          options={[{ value: '', label: t.explore.both }, { value: 'natura2000', label: t.kinds.natura2000 }, { value: 'park', label: t.kinds.park }]} />
        <p className="muted small num" role="status">{t.explore.count(found.length)}</p>
      </div>
      <ul className="arealinks">
        {found.slice(0, shown).map((a) => (
          <li key={a.ref}><Link to={areaPath(a.ref)}><span>{a.name}</span><small>{t.kinds[a.kind]}</small></Link></li>
        ))}
      </ul>
      {found.length > shown && <div><Button variant="secondary" onClick={() => setShown(shown + PAGE * 2)}>{t.explore.more(found.length - shown)}</Button></div>}
    </section>
  );
}
