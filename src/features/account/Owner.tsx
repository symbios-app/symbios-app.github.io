// Kleine bouwstenen voor persoonlijk of gedeeld: van wie een item is, ermee delen, en foutmeldingen.
import { useState } from 'react';
import { formatDate } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import type { Owned } from '../../data/items';
import { account, AccountError } from '../../data/remote/account';
import { Select } from '../../ui/components';

/** Kies van wie iets nieuws wordt: van jezelf of van een groep. Alleen met account en groepen. */
export function OwnerSelect({ value, onChange }: { value: string; onChange: (groupId: string) => void }) {
  const t = useMessages();
  const { status, groups } = account.use();
  if (status !== 'in' || !groups.length) return null;
  return (
    <Select label={t.account.owner} value={value} onChange={onChange}
      options={[{ value: '', label: t.account.onlyMe }, ...groups.map((g) => ({ value: g.id, label: g.name }))]} />
  );
}

/** Van wie het is en wie het laatst wijzigde. Zonder account niets (dan is alles van jou, in deze browser). */
export function OwnerTag({ item }: { item: Owned }) {
  const t = useMessages();
  const locale = useLocale();
  const { status, groups } = account.use();
  if (status !== 'in') return null;
  if (item.local) return <span className="tag tag-local">{t.account.onDevice}</span>;
  const group = groups.find((g) => g.id === item.groupId);
  if (!group) return <span className="tag">{t.account.onlyMe}</span>;
  const by = group.members.find((m) => m.userId === item.updatedBy)?.name ?? t.account.someone;
  return (
    <span className="tag tag-group" title={item.updatedAt ? t.account.changedBy(by, formatDate(item.updatedAt.slice(0, 10), 'day', locale)) : undefined}>
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17" cy="9.5" r="2.6" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M3 19c.6-3.4 3-5 6-5s5.4 1.6 6 5M14.5 14.6c2.8-.4 5.6.9 6.5 4.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      {group.name}
      {item.updatedAt && <span className="visually-hidden">. {t.account.changedBy(by, formatDate(item.updatedAt.slice(0, 10), 'day', locale))}</span>}
    </span>
  );
}

/** Delen met een groep of terug naar alleen jezelf. */
export function ShareSelect({ item, label, onShare }: { item: Owned; label: string; onShare: (groupId: string | null) => Promise<void> }) {
  const t = useMessages();
  const { status, groups } = account.use();
  const [error, setError] = useState<string | null>(null);
  const message = useAccountError();
  if (status !== 'in' || !groups.length) return null;
  return (
    <span className="share">
      <label>
        <span className="visually-hidden">{`${t.account.share}: ${label}`}</span>
        <select className="select select-small" value={item.local ? 'lokaal' : item.groupId ?? ''}
          onChange={(e) => {
            setError(null);
            onShare(e.target.value === '' ? null : e.target.value).catch((err) => setError(message(err)));
          }}>
          {item.local && <option value="lokaal" disabled>{t.account.onDevice}</option>}
          <option value="">{t.account.onlyMe}</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </label>
      {error && <span className="small error" role="alert">{error}</span>}
    </span>
  );
}

/** Foutmelding in gewone taal. */
export function useAccountError() {
  const t = useMessages();
  return (error: unknown) => {
    const key = error instanceof AccountError ? error.message : '';
    return key === 'limit' || key === 'invite' || key === 'denied' || key === 'offline'
      ? t.account.errors[key]
      : t.account.errors.other(error instanceof Error ? error.message : String(error));
  };
}
