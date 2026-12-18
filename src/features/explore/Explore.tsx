import { lazy, useCallback, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { crossesItself, hectares, type Point } from '../../../shared/geo';
import { useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { useTitle } from '../../app/useTitle';
import { RADII, areaPath, areasAt, boxParam, boxText, drawnRef, isLarge, natureInView, naturaRef, pointRef, type Place } from '../../data/areas';
import { roundBox, type Box } from '../../data/live/wdpa';
import { useFollowedAreas } from '../../data/items';
import { Button, Select } from '../../ui/components';
import Lazy from '../map/Lazy';
import AreaList from './AreaList';
import { FEATURED } from './featured';
import { ToneChip } from '../../ui/tones';
import PlaceSearch from './PlaceSearch';

const PickMap = lazy(() => import('./PickMap'));
type Spot = { lat: number; lon: number; name?: string; fly?: boolean };

export default function Explore() {
  const t = useMessages();
  const e = t.explore;
  useTitle(e.title);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [spot, setSpot] = useState<Spot | null>(null);
  // Een land of provincie uit het zoekveld (of van de startpagina) tonen we als kader, zonder plek.
  const [view, setView] = useState(() => {
    const box = boxParam(params.get('kader'));
    return box ? { box, key: 0 } : null;
  });
  const [shown, setShown] = useState<Box | null>(null);
  // Hele werelddelen zeggen weinig: pas vanaf ±60° breed.
  const viewKey = shown && shown[2] - shown[0] <= 60 ? roundBox(shown).join(',') : '';
  const inView = useAsync(viewKey ? `inbeeld:${viewKey}` : '', async () => (shown && viewKey ? natureInView(shown) : []));
  const [radius, setRadius] = useState<number>(1000);
  const [drawing, setDrawing] = useState<Point[] | null>(null);
  const [drawName, setDrawName] = useState('');
  const [problem, setProblem] = useState('');
  const [natura, setNatura] = useState(true);
  const [noLocation, setNoLocation] = useState(false);
  // Tekenen en de kaartlaag staan onder "Meer opties": op een groot scherm open, op een telefoon dicht (de kaart gaat voor).
  const [wide] = useState(() => window.matchMedia?.('(min-width: 62rem)').matches ?? false);
  const centre = useRef<(() => { lat: number; lon: number }) | null>(null);
  const list = useFollowedAreas();

  const here = useAsync(spot ? `punt:${spot.lat},${spot.lon}` : 'geen', async () => (spot ? areasAt(spot.lat, spot.lon) : []));

  const locateFailed = useCallback(() => setNoLocation(true), []);
  const pick = useCallback((lat: number, lon: number) => {
    setProblem('');
    setNoLocation(false);
    setDrawing((current) => {
      if (current) return [...current, [lon, lat]];
      setSpot({ lat, lon });
      return null;
    });
  }, []);

  const setParam = (key: string, value: string) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    if (value) next.set(key, value);
    else next.delete(key);
    return next;
  }, { replace: true, preventScrollReset: true });

  const finish = () => {
    if (!drawing || drawing.length < 3) return;
    const ring: Point[] = [...drawing, drawing[0]];
    if (crossesItself(ring)) return setProblem(e.crosses);
    if (hectares([[ring]]) > 250_000) return setProblem(e.tooLarge);
    navigate(areaPath(drawnRef(drawing), drawName.trim() || undefined));
  };

  const radiusLabel = e.meters(radius);
  const kind = params.get('soort');

  return (
    <div className="page">
      <div className="page-head">
        <h1>{e.title}</h1>
        <p className="muted">{e.lead}</p>
      </div>

      <div className="explore">
        <div className="explore-search">
          <PlaceSearch largeOnMap onPlace={(p: Place) => {
            setDrawing(null);
            if (isLarge(p) && p.extent) {
              setSpot(null);
              setView({ box: p.extent, key: Date.now() });
              setParam('kader', boxText(p.extent));
              return;
            }
            setSpot({ lat: p.lat, lon: p.lon, name: p.name, fly: true });
            if (p.radius) setRadius(p.radius);
          }} />
        </div>

        {/* Op een telefoon direct onder het zoekveld: de kaart is de kern. */}
        <Lazy className="map map-explore">
          <PickMap spot={spot} view={view} onView={setShown} radius={radius} drawing={drawing} natura={natura} onPick={pick} onLocateFailed={locateFailed} centreRef={centre} />
        </Lazy>

        <div className="explore-side">
          {drawing === null ? (
            <>
              {spot ? (
                <div className="card" aria-live="polite">
                  <h2 className="card-title">{e.chosen}</h2>
                  <p className="muted small num">{spot.name ?? `${spot.lat.toFixed(4)}, ${spot.lon.toFixed(4)}`}</p>
                  {/* De straal pas als er een plek is: daarvoor zegt hij niets. */}
                  <Select
                    label={e.radius}
                    value={String(radius)}
                    onChange={(v) => setRadius(Number(v))}
                    options={RADII.map((r) => ({ value: String(r), label: e.meters(r) }))}
                  />
                  <Button to={areaPath(pointRef(spot.lat, spot.lon, radius), spot.name)}>{e.here(radiusLabel)}</Button>
                  {!here.data && !here.error && <p className="muted small">{e.lookingUp}</p>}
                  {!!here.data?.length && (
                    <>
                      <p className="small">{e.protectedHere}</p>
                      <ul className="arealinks compact">
                        {here.data.map((a) => <li key={a.ref}><Link to={areaPath(a.ref)}><span>{a.name}</span><small>{a.designation ?? t.kinds[a.kind]}</small></Link></li>)}
                      </ul>
                    </>
                  )}
                </div>
              ) : <p className="muted">{e.mapHint}</p>}
              {noLocation && <p className="small problem" role="status">{e.noLocation}</p>}
              {viewKey && !!inView.data?.length && (
                <div>
                  <h2 className="card-title">{e.inView}</h2>
                  <ul className="arealinks compact">
                    {inView.data.map((a) => <li key={a.ref}><Link to={areaPath(a.ref)}><span>{a.name}</span><small>{a.designation ?? t.kinds[a.kind]}</small></Link></li>)}
                  </ul>
                  <p className="muted small">{e.inViewHint}</p>
                </div>
              )}
              <details className="explore-options" open={wide}>
                <summary className="button button-ghost">{e.options}</summary>
                <div className="explore-options-body">
                  <div className="row">
                    <Button variant="secondary" onClick={() => { setDrawing([]); setSpot(null); setProblem(''); }}>{e.draw}</Button>
                    <Button variant="ghost" onClick={() => { const c = centre.current?.(); if (c) setSpot(c); }}>{e.centre}</Button>
                  </div>
                  <label className="check">
                    <input type="checkbox" checked={natura} onChange={(ev) => setNatura(ev.target.checked)} />
                    {e.layer}
                  </label>
                </div>
              </details>
            </>
          ) : (
            <div className="card">
              <h2 className="card-title">{e.draw}</h2>
              <p className="muted small" role="status">{e.drawHint} ({drawing.length})</p>
              <label className="field">
                <span>{e.name}</span>
                <input className="input" value={drawName} maxLength={80} onChange={(ev) => setDrawName(ev.target.value)} />
              </label>
              {problem && <p className="small problem" role="alert">{problem}</p>}
              <div className="row">
                <Button disabled={drawing.length < 3} onClick={finish}>{e.finish}</Button>
                <Button variant="secondary" onClick={() => { const c = centre.current?.(); if (c) pick(c.lat, c.lon); }}>{e.centre}</Button>
                <Button variant="ghost" disabled={!drawing.length} onClick={() => { setDrawing(drawing.slice(0, -1)); setProblem(''); }}>{e.undo}</Button>
                <Button variant="ghost" onClick={() => { setDrawing(null); setProblem(''); }}>{e.cancel}</Button>
              </div>
            </div>
          )}

          {list.length > 0 && (
            <div>
              <h2 className="card-title">{e.followed}</h2>
              <ul className="arealinks compact">
                {list.map((a) => <li key={a.ref}><Link to={areaPath(a.ref, a.name)}><span>{a.name}</span></Link></li>)}
              </ul>
            </div>
          )}
        </div>
      </div>

      <section className="section" aria-labelledby="uitgelicht">
        <h2 id="uitgelicht">{e.featured}</h2>
        <ul className="arealinks">
          {FEATURED.map((name) => (
            <li key={name}><Link to={areaPath(naturaRef(name))}><ToneChip tone="life" /><span>{name}</span><small>{t.kinds.natura2000}</small></Link></li>
          ))}
        </ul>
      </section>

      <AreaList
        filter={params.get('q') ?? ''}
        kind={kind === 'natura2000' || kind === 'park' ? kind : ''}
        onFilter={(v) => setParam('q', v)}
        onKind={(v) => setParam('soort', v)}
      />
    </div>
  );
}
