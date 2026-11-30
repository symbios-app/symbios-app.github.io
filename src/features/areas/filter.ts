// Zoeken, filteren en sorteren van de gebiedenlijst. De keuzes staan in de URL, dus deelbaar.
import type { AreaSummary } from '../../data';

export type Filters = { q: string; province: string; type: string; manager: string; status: '' | 'natura2000' | 'park'; sort: Sort };
export type Sort = 'name' | 'worst' | 'best' | 'size';

const SORTS: Sort[] = ['name', 'worst', 'best', 'size'];

export function filtersFrom(params: URLSearchParams): Filters {
  const status = params.get('status');
  const sort = params.get('sort') as Sort;
  return {
    q: params.get('q') ?? '',
    province: params.get('provincie') ?? '',
    type: params.get('type') ?? '',
    manager: params.get('beheerder') ?? '',
    status: status === 'natura2000' || status === 'park' ? status : '',
    sort: SORTS.includes(sort) ? sort : 'name',
  };
}

export function paramsFrom(filters: Filters) {
  const params = new URLSearchParams();
  const entries = {
    q: filters.q, provincie: filters.province, type: filters.type, beheerder: filters.manager, status: filters.status,
    sort: filters.sort === 'name' ? '' : filters.sort,
  };
  for (const [key, value] of Object.entries(entries)) if (value) params.set(key, value);
  return params;
}

/** Zoeken zonder op hoofdletters of accenten te letten. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function applyFilters(items: AreaSummary[], f: Filters) {
  const q = plain(f.q.trim());
  const found = items.filter(({ area }) =>
    (!q || plain(area.name).includes(q))
    && (!f.province || (area.provinces as string[]).includes(f.province))
    && (!f.type || area.type === f.type)
    && (!f.manager || area.managers.includes(f.manager))
    && (!f.status || area.natura2000 === (f.status === 'natura2000')));
  const score = (s: AreaSummary) => s.health.score ?? -1;
  const order: Record<Sort, (a: AreaSummary, b: AreaSummary) => number> = {
    name: () => 0,
    worst: (a, b) => score(a) - score(b),
    best: (a, b) => score(b) - score(a),
    size: (a, b) => b.area.ha - a.area.ha,
  };
  return found.sort((a, b) => order[f.sort](a, b) || a.area.name.localeCompare(b.area.name, 'nl'));
}
