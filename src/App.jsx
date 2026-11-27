import { useCallback, useEffect, useState } from 'react';
import { SOURCES, DEFAULT_SOURCE } from './lib/sources.js';
import { getLatest, loadHistory } from './lib/history.js';
import { analyze } from './lib/analysis.js';
import { clearCache } from './lib/cache.js';
import { isSupabaseConfigured } from './lib/supabase.js';
import Chart from './components/Chart.jsx';
import Stats from './components/Stats.jsx';

const ORIGIN_LABEL = {
  'browser-cache': 'uit browsercache',
  'supabase-cache': 'uit Supabase-cache',
  api: 'vers van de API',
};

export default function App() {
  const sourceId = DEFAULT_SOURCE;
  const source = SOURCES[sourceId];

  const [latest, setLatest] = useState(null);
  const [origin, setOrigin] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(
    async (force = false) => {
      setLoading(true);
      setError(null);
      try {
        const { snapshot, origin } = await getLatest(sourceId, { force });
        setLatest(snapshot);
        setOrigin(origin);
        setHistory(await loadHistory(sourceId));
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    },
    [sourceId],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  const stats = analyze(history);

  return (
    <main>
      <header>
        <h1>Symbios</h1>
        <p className="muted">Testsite: externe API → opslag → history → analyse</p>
      </header>

      <section className="card status">
        <div>
          <span className={`dot ${isSupabaseConfigured ? 'ok' : 'warn'}`} />
          {isSupabaseConfigured
            ? 'Verbonden met Supabase'
            : 'Supabase niet ingesteld – history wordt lokaal in je browser bewaard'}
        </div>
        <div className="actions">
          <button onClick={() => refresh(false)} disabled={loading}>
            Vernieuwen
          </button>
          <button onClick={() => { clearCache(); refresh(true); }} disabled={loading}>
            Forceer API-call
          </button>
        </div>
      </section>

      {error && <p className="card error">{error}</p>}

      <section className="card">
        <h2>{source.label}</h2>
        {latest ? (
          <>
            <p className="big">
              {latest.value} {source.unit}
            </p>
            <p className="muted">
              Meting van {new Date(latest.observed_at).toLocaleString('nl-NL')} ·{' '}
              {ORIGIN_LABEL[origin]}
            </p>
          </>
        ) : (
          <p className="muted">{loading ? 'Laden…' : 'Nog geen data'}</p>
        )}
      </section>

      <section className="card">
        <h2>History</h2>
        <Chart stats={stats} unit={source.unit} />
      </section>

      <section className="card">
        <h2>Analyse</h2>
        <Stats stats={stats} unit={source.unit} />
      </section>
    </main>
  );
}
