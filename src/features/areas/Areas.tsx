import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { useTitle } from '../../app/useTitle';
import { areaSummaries } from '../../data';
import { Button, EmptyState, ErrorState, Loading, SampleLabel, Select } from '../../ui/components';
import AreaCard from './AreaCard';
import LazyMap from './LazyMap';
import { applyFilters, filtersFrom, paramsFrom, type Filters, type Sort } from './filter';

const unique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'nl'));

export default function Areas() {
  const t = useMessages();
  const a = t.areas;
  useTitle(a.title);
  const [params, setParams] = useSearchParams();
  const filters = filtersFrom(params);
  const { data, error, loading, retry } = useAsync('areas', areaSummaries);
  const [highlight, setHighlight] = useState<string>();

  // Dezelfde lijst zolang de URL niet verandert, anders tekent de kaart bij elke muisbeweging opnieuw.
  const query = params.toString();
  const shown = useMemo(() => (data ? applyFilters(data, filtersFrom(new URLSearchParams(query))) : []), [data, query]);

  const change = (part: Partial<Filters>) => setParams(paramsFrom({ ...filters, ...part }), { replace: true, preventScrollReset: true });
  const active = paramsFrom({ ...filters, sort: 'name' }).toString() !== '';

  const choices = (values: string[], label: (v: string) => string = (v) => v) =>
    [{ value: '', label: a.all }, ...values.map((v) => ({ value: v, label: label(v) }))];

  return (
    <div className="page">
      <div className="page-head">
        <h1>{a.title}</h1>
        <p className="muted">{a.lead}</p>
        <SampleLabel />
      </div>

      {error && <ErrorState message={error} onRetry={retry} />}
      {loading && <Loading lines={5} />}

      {data && (
        <>
          <search className="filters">
            <label className="field filters-search">
              <span>{a.search}</span>
              <input className="input" type="search" value={filters.q} onChange={(e) => change({ q: e.target.value })} />
            </label>
            <Select label={a.province} value={filters.province} onChange={(province) => change({ province })}
              options={choices(unique(data.flatMap((s) => s.area.provinces)))} />
            <Select label={a.type} value={filters.type} onChange={(type) => change({ type })}
              options={choices(unique(data.map((s) => s.area.type)), (v) => t.areaTypes[v as keyof typeof t.areaTypes])} />
            <Select label={a.manager} value={filters.manager} onChange={(manager) => change({ manager })}
              options={choices(unique(data.flatMap((s) => s.area.managers)), (v) => (v === 'Meerdere beheerders' ? a.multipleManagers : v))} />
            <Select label={a.status} value={filters.status} onChange={(status) => change({ status })}
              options={[{ value: '', label: a.all }, { value: 'natura2000', label: a.natura2000 }, { value: 'park', label: a.nationalPark }]} />
            <Select<Sort> label={a.sort} value={filters.sort} onChange={(sort) => change({ sort })}
              options={[{ value: 'name', label: a.sortName }, { value: 'worst', label: a.sortWorst }, { value: 'best', label: a.sortBest }, { value: 'size', label: a.sortSize }]} />
          </search>

          <div className="row">
            <p className="num" role="status">{a.count(shown.length, data.length)}</p>
            {active && <Button variant="ghost" onClick={() => change({ q: '', province: '', type: '', manager: '', status: '' })}>{a.reset}</Button>}
          </div>

          {shown.length === 0 ? (
            <EmptyState title={a.noneTitle}>{a.noneText}</EmptyState>
          ) : (
            <div className="split">
              <div className="split-map"><LazyMap items={shown} highlight={highlight} /></div>
              <ul className="split-list">
                {shown.map((summary) => (
                  <li key={summary.area.slug}><AreaCard summary={summary} heading="h2" onFocusArea={setHighlight} /></li>
                ))}
              </ul>
            </div>
          )}
          <p className="muted small">{a.handFilled}</p>
        </>
      )}
    </div>
  );
}
