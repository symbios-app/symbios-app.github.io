import { useState } from 'react';
import { Link } from 'react-router';
import { formatDate, formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { areaPath, resolveArea } from '../../data/areas';
import { removeThresholdItem, toggleFollowItem, useFollowItems, useThresholdItems, type ThresholdItem } from '../../data/items';
import { removeUpload, uploads } from '../../data/local';
import Groups, { AccountCard } from '../account/Groups';
import { OwnerTag, useAccountError } from '../account/Owner';
import { VARIABLES } from '../../data/variables';
import { Button, DataTable, StatusBadge } from '../../ui/components';
import { loadVariable } from '../compare/loadVariable';
import { standOf, useRuleText } from './Limits';

type Checked = 'busy' | 'failed' | { value: number; until: string; breached: boolean; fresh: boolean } | null;

export default function Mine() {
  const t = useMessages();
  const m = t.mine;
  const locale = useLocale();
  useTitle(m.title);
  const list = useFollowItems();
  const rules = useThresholdItems();
  const [error, setError] = useState<string | null>(null);
  const message = useAccountError();
  const attempt = (task: Promise<void>) => { setError(null); task.catch((err) => setError(message(err))); };
  const files = uploads.use();
  const text = useRuleText();
  const [checked, setChecked] = useState<Record<string, Checked>>({});

  // Pas op verzoek: elke controle haalt gegevens op bij de bronnen.
  const check = async () => {
    setChecked(Object.fromEntries(rules.map((r) => [r.id, 'busy' as const])));
    for (const rule of rules) {
      let outcome: Checked;
      try {
        const area = await resolveArea(rule.ref, rule.area);
        outcome = standOf(rule, await loadVariable(area, rule.variable));
      } catch {
        outcome = 'failed';
      }
      setChecked((current) => ({ ...current, [rule.id]: outcome }));
    }
  };

  const state = (rule: ThresholdItem) => {
    const value = checked[rule.id];
    if (value === undefined) return '–';
    if (value === 'busy') return m.checking;
    if (value === 'failed') return <StatusBadge status="unknown" label={m.failed} />;
    if (value === null) return <StatusBadge status="unknown" label={m.noValue} />;
    if (!value.fresh) {
      return (
        <>
          <StatusBadge status="unknown" label={m.notCurrent} />
          <br />
          <span className="muted small">{m.lastMeasured(formatDate(value.until, 'day', locale))}</span>
        </>
      );
    }
    return (
      <>
        <StatusBadge status={value.breached ? 'poor' : 'good'} label={value.breached ? m.breached : m.fine} />
        <br />
        <span className="muted small num">{t.limits.now(`${formatNumber(value.value, VARIABLES[rule.variable].digits, locale)} ${VARIABLES[rule.variable].unit}`.trim(), formatDate(value.until, 'day', locale))}</span>
      </>
    );
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>{m.title}</h1>
        <p className="muted">{m.lead}</p>
      </div>
      <AccountCard />
      <Groups />
      {error && <p className="error" role="alert">{error}</p>}

      <section className="section" aria-labelledby="volg">
        <h2 id="volg">{m.followed}</h2>
        {list.length === 0 ? <p className="muted">{m.noFollowed}</p> : (
          <ul className="rules">
            {list.map((a) => (
              <li key={a.id}>
                <Link to={areaPath(a.ref, a.name)}>{a.name}</Link>
                <OwnerTag item={a} />
                <Button variant="ghost" aria-label={`${m.unfollow}: ${a.name}`} onClick={() => attempt(toggleFollowItem({ ref: a.ref, name: a.name }, list, a.groupId))}>{m.unfollow}</Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="section" aria-labelledby="waarschuwingen">
        <h2 id="waarschuwingen">{m.thresholds}</h2>
        <p className="muted">{m.thresholdsText}</p>
        {rules.length === 0 ? <p className="muted">{m.noThresholds}</p> : (
          <>
            <div><Button onClick={() => void check()} disabled={Object.values(checked).includes('busy')}>{m.check}</Button></div>
            <DataTable
              stack
              caption={m.thresholds}
              rows={rules}
              rowKey={(r) => r.id}
              columns={[
                { key: 'area', label: m.area, render: (r) => <Link to={areaPath(r.ref, r.area)}>{r.area}</Link> },
                { key: 'rule', label: m.rule, render: (r) => <>{text(r)} <OwnerTag item={r} /></> },
                { key: 'state', label: m.state, render: state },
                { key: 'remove', label: m.remove, render: (r) => <Button variant="ghost" aria-label={`${m.remove}: ${text(r)}`} onClick={() => attempt(removeThresholdItem(r))}>×</Button> },
              ]}
            />
          </>
        )}
        <div className="card">
          <h3 className="card-title">{m.email}</h3>
          <p className="muted small">{m.emailText}</p>
        </div>
      </section>

      <section className="section" aria-labelledby="metingen">
        <h2 id="metingen">{m.uploads}</h2>
        {files.length === 0 ? <p className="muted">{m.noUploads}</p> : (
          <DataTable
            stack
            caption={m.uploads}
            rows={files}
            rowKey={(f) => f.id}
            columns={[
              { key: 'area', label: m.area, render: (f) => <Link to={`${areaPath(f.ref, f.area)}&tab=beheer`}>{f.area}</Link> },
              { key: 'name', label: m.file, render: (f) => `${f.name}${f.unit ? ` (${f.unit})` : ''}` },
              { key: 'rows', label: m.rows, align: 'right', render: (f) => f.points.length },
              { key: 'remove', label: m.remove, render: (f) => <Button variant="ghost" aria-label={t.upload.remove(f.name)} onClick={() => removeUpload(f.id)}>×</Button> },
            ]}
          />
        )}
      </section>
    </div>
  );
}
