import { lazy, useCallback, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { crossesItself, hectares, type Point } from '../../../shared/geo';
import { useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { useTitle } from '../../app/useTitle';
import { RADII, areaPath, areasAt, drawnRef, pointRef, type Place } from '../../data/areas';
import { useFollowedAreas } from '../../data/items';
import { Button, Select } from '../../ui/components';
import Lazy from '../map/Lazy';
import AreaList from './AreaList';
import PlaceSearch from './PlaceSearch';

const PickMap = lazy(() => import('./PickMap'));
type Spot = { lat: number; lon: number; name?: string };

export default function Explore() {
  const t = useMessages();
  const e = t.explore;
  useTitle(e.title);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [spot, setSpot] = useState<Spot | null>(null);
  const [radius, setRadius] = useState<number>(1000);
  const [drawing, setDrawing] = useState<Point[] | null>(null);
  const [drawName, setDrawName] = useState('');
  const [problem, setProblem] = useState('');
  const [natura, setNatura] = useState(true);
  const centre = useRef<(() => { lat: number; lon: number }) | null>(null);
  const list = useFollowedAreas();

  const here = useAsync(spot ? `punt:${spot.lat},${spot.lon}` : 'geen', async () => (spot ? areasAt(spot.lat, spot.lon) : []));

  const pick = useCallback((lat: number, lon: number) => {
    setProblem('');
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
        <div className="explore-side">
          <PlaceSearch onPlace={(p: Place) => { setDrawing(null); setSpot({ lat: p.lat, lon: p.lon, name: p.name }); if (p.radius) setRadius(p.radius); }} />

          {drawing === null ? (
            <>
              <Select
                label={e.radius}
                value={String(radius)}
                onChange={(v) => setRadius(Number(v))}
                options={RADII.map((r) => ({ value: String(r), label: e.meters(r) }))}
              />
              {spot ? (
                <div className="card" aria-live="polite">
                  <h2 className="card-title">{e.chosen}</h2>
                  <p className="muted small num">{spot.name ?? `${spot.lat.toFixed(4)}, ${spot.lon.toFixed(4)}`}</p>
                  <Button to={areaPath(pointRef(spot.lat, spot.lon, radius), spot.name)}>{e.here(radiusLabel)}</Button>
                  {!here.data && !here.error && <p className="muted small">{e.lookingUp}</p>}
                  {!!here.data?.length && (
                    <>
                      <p className="small">{e.protectedHere}</p>
                      <ul className="arealinks compact">
                        {here.data.map((a) => <li key={a.ref}><Link to={areaPath(a.ref)}><span>{a.name}</span><small>{t.kinds[a.kind]}</small></Link></li>)}
                      </ul>
                    </>
                  )}
                </div>
              ) : <p className="muted">{e.mapHint}</p>}
              <div className="row">
                <Button variant="secondary" onClick={() => { setDrawing([]); setSpot(null); setProblem(''); }}>{e.draw}</Button>
                <Button variant="ghost" onClick={() => { const c = centre.current?.(); if (c) setSpot(c); }}>{e.centre}</Button>
              </div>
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

          <label className="check">
            <input type="checkbox" checked={natura} onChange={(ev) => setNatura(ev.target.checked)} />
            {e.layer}
          </label>

          {list.length > 0 && (
            <div>
              <h2 className="card-title">{e.followed}</h2>
              <ul className="arealinks compact">
                {list.map((a) => <li key={a.ref}><Link to={areaPath(a.ref, a.name)}><span>{a.name}</span></Link></li>)}
              </ul>
            </div>
          )}
        </div>

        <Lazy className="map map-explore">
          <PickMap spot={spot} radius={radius} drawing={drawing} natura={natura} onPick={pick} centreRef={centre} />
        </Lazy>
      </div>

      <AreaList
        filter={params.get('q') ?? ''}
        kind={kind === 'natura2000' || kind === 'park' ? kind : ''}
        onFilter={(v) => setParam('q', v)}
        onKind={(v) => setParam('soort', v)}
      />
    </div>
  );
}
