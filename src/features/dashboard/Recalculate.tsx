// Knop onder Beheer: de bronnen voor de score opnieuw ophalen (niet uit de browseropslag) en de score
// opnieuw uitrekenen. Eens per 10 minuten per plek, om de gratis bronnen niet te overbelasten.
import { useEffect, useState } from 'react';
import { useLocale, useMessages } from '../../app/preferences';
import { lastRecalc, recalculate, waitFor } from '../../data/live/refresh';
import type { Area } from '../../data/types';
import { Button, Spinner } from '../../ui/components';
import type { Sources } from './useSources';

type Phase = 'idle' | 'clearing' | 'started' | 'loading' | 'done';

export default function Recalculate({ area, sources, score, settled }: {
  area: Area; sources: Sources; score: number | null; settled: boolean;
}) {
  const t = useMessages();
  const r = t.dash;
  const locale = useLocale();
  const [phase, setPhase] = useState<Phase>('idle');
  const [before, setBefore] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const wait = waitFor(area.ref, now);
  const last = lastRecalc(area.ref);

  // De wachttijd aftellen.
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [wait]);

  // Klaar zodra de bronnen eerst weer laden en daarna allemaal binnen (of mislukt) zijn.
  useEffect(() => {
    if (phase === 'started' && !settled) setPhase('loading');
    if (phase === 'loading' && settled) setPhase('done');
  }, [phase, settled]);

  const run = async () => {
    setBefore(score);
    setPhase('clearing');
    const ok = await recalculate(area, sources.wells.data?.wells ?? []);
    setNow(Date.now());
    if (!ok) { setPhase('idle'); return; }
    setPhase('started');
    sources.reload();
  };

  const time = (at: number) => new Date(at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const busy = phase === 'clearing' || phase === 'started' || phase === 'loading';
  const show = (v: number | null) => (v === null ? '–' : String(v));

  return (
    <section className="section card" aria-labelledby="herberekenen">
      <h2 id="herberekenen" className="card-title">{r.recalcTitle}</h2>
      <p className="muted small">{r.recalcText}</p>
      <div className="row">
        <Button onClick={() => void run()} disabled={busy || wait > 0}>{r.recalcButton}</Button>
        <p className="small row" role="status">
          {busy && <Spinner size="s" />}
          {busy ? r.recalcBusy
            : phase === 'done' ? r.recalcDone(last ? time(last) : '', show(before), show(score))
              : wait > 0 ? r.recalcWait(Math.ceil(wait / 60_000), last ? time(last) : '')
                : ''}
        </p>
      </div>
    </section>
  );
}
