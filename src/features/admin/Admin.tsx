// Beheer: API-gebruik, opslag, gebruikers en groepen, en de grenzen aanpassen. Alleen voor beheerders. De database
// controleert dat zelf (supabase/migrations/20261205120000_beheer.sql); deze pagina laat alleen niets zien wat niet mag.
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { useTitle } from '../../app/useTitle';
import {
  account, AccountError, adminOverview, adminSetQuota, adminSetStorage, startAccount, type Overview, type QuotaRow,
} from '../../data/remote/account';
import { Button, DataTable, EmptyState, ErrorState, KpiTile, Loading, Select } from '../../ui/components';
import { useAccountError } from '../account/Owner';

type Texts = ReturnType<typeof useMessages>['admin'];

/** Een foutmelding van een beheerfunctie; een ongeldige grens krijgt uitleg over wat wel mag. */
function useAdminError() {
  const b = useMessages().admin;
  const other = useAccountError();
  return (error: unknown) => (error instanceof AccountError && error.message === 'invalid' ? b.invalid : other(error));
}

function useSave(onSaved: () => void) {
  const message = useAdminError();
  const [state, setState] = useState<{ busy: boolean; error: string | null; done: boolean }>({ busy: false, error: null, done: false });
  const run = (work: () => Promise<void>) => {
    setState({ busy: true, error: null, done: false });
    work().then(() => { setState({ busy: false, error: null, done: true }); onSaved(); },
      (e) => setState({ busy: false, error: message(e), done: false }));
  };
  return [state, run] as const;
}

function SaveState({ state, b }: { state: { error: string | null; done: boolean }; b: Texts }) {
  if (state.error) return <p className="small error" role="alert">{state.error}</p>;
  return state.done ? <p className="small muted" role="status">{b.saved}</p> : null;
}

function QuotaForm({ quota, onSaved }: { quota: QuotaRow[]; onSaved: () => void }) {
  const b = useMessages().admin;
  const [source, setSource] = useState(quota[0]?.source ?? '');
  const row = quota.find((q) => q.source === source) ?? quota[0];
  const [values, setValues] = useState({ minute: String(row?.max_per_minute ?? ''), day: String(row?.max_per_day ?? ''), enabled: row?.enabled ?? true });
  const [state, run] = useSave(onSaved);
  const choose = (next: string) => {
    const q = quota.find((x) => x.source === next)!;
    setSource(next);
    setValues({ minute: String(q.max_per_minute), day: String(q.max_per_day), enabled: q.enabled });
  };
  if (!row) return null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(() => adminSetQuota(source, Number(values.minute), Number(values.day), values.enabled));
  };
  return (
    <form className="card inline-form" onSubmit={submit} aria-label={b.editQuota}>
      <Select label={b.source} value={source} onChange={choose} options={quota.map((q) => ({ value: q.source, label: q.source }))} />
      <label className="field">
        <span>{b.perMinute}</span>
        <input className="input" type="number" min={1} max={5000} required value={values.minute} onChange={(e) => setValues({ ...values, minute: e.target.value })} />
      </label>
      <label className="field">
        <span>{b.perDay}</span>
        <input className="input" type="number" min={1} max={100000} required value={values.day} onChange={(e) => setValues({ ...values, day: e.target.value })} />
      </label>
      <label className="check">
        <input type="checkbox" checked={values.enabled} onChange={(e) => setValues({ ...values, enabled: e.target.checked })} />
        {b.on}
      </label>
      <Button type="submit" disabled={state.busy}>{b.save}</Button>
      {row.official_limit && <p className="small muted">{b.official}: {row.official_limit}</p>}
      <SaveState state={state} b={b} />
    </form>
  );
}

function StorageForm({ storage, onSaved }: { storage: Overview['storage']; onSaved: () => void }) {
  const b = useMessages().admin;
  const [soft, setSoft] = useState(String(storage.soft_limit_mb));
  const [hard, setHard] = useState(String(storage.hard_limit_mb));
  const [state, run] = useSave(onSaved);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(() => adminSetStorage(Number(soft), Number(hard)));
  };
  return (
    <form className="card inline-form" onSubmit={submit} aria-label={b.storage}>
      <label className="field">
        <span>{b.softLimit}</span>
        <input className="input" type="number" min={50} max={479} required value={soft} onChange={(e) => setSoft(e.target.value)} />
      </label>
      <label className="field">
        <span>{b.hardLimit}</span>
        <input className="input" type="number" min={51} max={480} required value={hard} onChange={(e) => setHard(e.target.value)} />
      </label>
      <Button type="submit" disabled={state.busy}>{b.save}</Button>
      <SaveState state={state} b={b} />
    </form>
  );
}

function Panel({ data, reload }: { data: Overview; reload: () => void }) {
  const t = useMessages();
  const b = t.admin;
  const locale = useLocale();
  const n = (value: number, digits = 0) => formatNumber(value, digits, locale);
  const time = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
  const { counts, storage } = data;
  const stateOf = (q: QuotaRow) => {
    if (!q.enabled) return b.off;
    if (q.blocked_until && new Date(q.blocked_until) > new Date()) return b.blockedUntil(time(q.blocked_until));
    return q.errors > 0 ? `${b.on}, ${b.errorsInRow(q.errors)}` : b.on;
  };
  return (
    <>
      <section className="section" aria-labelledby="beheer-mensen">
        <h2 id="beheer-mensen">{b.people}</h2>
        <div className="grid grid-5">
          <KpiTile label={b.users} value={n(counts.users)}><span className="small muted">{b.activeWeek(counts.active_week)}</span></KpiTile>
          <KpiTile label={b.groups} value={n(counts.groups)}><span className="small muted">{b.members(counts.members)}</span></KpiTile>
          <KpiTile label={b.follows} value={n(counts.follows)} />
          <KpiTile label={b.measures} value={n(counts.measures)} />
          <KpiTile label={b.thresholds} value={n(counts.thresholds)} />
        </div>
      </section>

      <section className="section" aria-labelledby="beheer-api">
        <h2 id="beheer-api">{b.api}</h2>
        <DataTable
          stack
          caption={b.api}
          rows={data.quota}
          rowKey={(q) => q.source}
          columns={[
            { key: 'source', label: b.source, render: (q) => <strong>{q.source}</strong> },
            { key: 'today', label: b.today, align: 'right', render: (q) => `${n(q.day_used)} / ${n(q.max_per_day)}` },
            { key: 'minute', label: b.perMinute, align: 'right', render: (q) => `${n(q.minute_used)} / ${n(q.max_per_minute)}` },
            { key: 'state', label: b.state, render: stateOf },
          ]}
        />
        <QuotaForm key={data.quota.map((q) => `${q.source}${q.max_per_minute}${q.max_per_day}${q.enabled}`).join()} quota={data.quota} onSaved={reload} />
      </section>

      <section className="section" aria-labelledby="beheer-opslag">
        <h2 id="beheer-opslag">{b.storage}</h2>
        <div className="grid grid-5">
          <KpiTile label={b.used} value={n(storage.size_mb, 1)} unit="MB">
            <span className="small muted">{b.ofHard(storage.hard_limit_mb)}</span>
            <meter className="admin-meter" min={0} max={storage.hard_limit_mb} low={storage.soft_limit_mb} high={storage.soft_limit_mb}
              optimum={0} value={storage.size_mb} aria-label={`${b.used}: ${n(storage.size_mb, 1)} MB ${b.ofHard(storage.hard_limit_mb)}`} />
          </KpiTile>
        </div>
        {storage.frozen && <p className="error" role="alert">{b.frozen}</p>}
        <StorageForm key={`${storage.soft_limit_mb}-${storage.hard_limit_mb}`} storage={storage} onSaved={reload} />
        <DataTable
          caption={b.tables}
          rows={data.tables}
          rowKey={(r) => r.name}
          columns={[
            { key: 'name', label: b.table, render: (r) => <code>{r.name}</code> },
            { key: 'mb', label: 'MB', align: 'right', render: (r) => n(r.mb, 2) },
            { key: 'rows', label: b.rows, align: 'right', render: (r) => n(r.rows) },
            { key: 'keep', label: b.keep, align: 'right', render: (r) => (r.keep_days ? b.days(r.keep_days) : '–') },
          ]}
        />
      </section>
    </>
  );
}

export default function Admin() {
  const t = useMessages();
  const b = t.admin;
  const { status, admin } = account.use();
  useTitle(b.title);
  useEffect(() => { void startAccount(); }, []);
  const [round, setRound] = useState(0);
  const overview = useAsync(`beheer:${admin}:${round}`, () => (admin ? adminOverview() : Promise.resolve(null)));
  const reload = () => setRound((r) => r + 1);

  let body;
  if (status === 'loading') body = <Loading />;
  else if (status !== 'in') body = <EmptyState level={2} title={b.signIn} action={<Link className="button button-primary" to="/inloggen">{t.account.signIn}</Link>} />;
  else if (!admin) body = <EmptyState level={2} title={b.noAccess} />;
  else if (overview.error) body = <ErrorState level={2} message={overview.error} onRetry={overview.retry} />;
  else if (!overview.data) body = <Loading />;
  else body = <Panel data={overview.data} reload={reload} />;

  return (
    <div className="page">
      <div className="page-head row">
        <h1>{b.title}</h1>
        {admin && <Button variant="ghost" onClick={reload}>{b.refresh}</Button>}
      </div>
      {body}
    </div>
  );
}
