import { useSearchParams } from 'react-router';
import { fewObservations } from '../../../shared/richness';
import { AMMONIA_PLANTS, AMMONIA_SENSITIVE, type AmmoniaLevel } from '../../../shared/ammonia';
import type { Period } from '../../../shared/aggregate';
import { formatNumber } from '../../charts/format';
import { useLocale, useMessages, usePreferences } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { GROUP_QUERY, gbifLink, loadSeason, loadSpecies, type SpeciesList } from '../../data/live/gbif';
import type { Area, Series, SpeciesRow } from '../../data/types';
import { SOURCES } from '../../data/variables';
import { DataTable, EmptyState, ErrorState, FilterChips, KpiTile, Loading, SourceInfo } from '../../ui/components';
import { toneStyle } from '../../ui/tones';
import { upperFirst } from '../../i18n';
import { monthName, peakMonth } from './species';
import PlantSignals from './PlantSignals';

const SEASON_ROWS = 12;

function Season({ area, rows, name }: { area: Area; rows: SpeciesRow[]; name: (r: SpeciesRow) => string }) {
  const t = useMessages();
  const locale = useLocale();
  const keys = rows.map((r) => r.key);
  const { data, error, retry } = useAsync(`seizoen:${area.ref}:${keys.join(',')}`, () => Promise.all(keys.map((k) => loadSeason(area, k))));
  if (error) return <ErrorState message={t.data.sourceError(SOURCES.gbif.name, null)} onRetry={retry} />;
  if (!data) return <Loading lines={6} />;
  const first = peakMonth(data[0] ?? []);
  return (
    <>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className="table-scroll" tabIndex={0} role="region" aria-label={t.dash.seasonTitle}>
        <table className="season">
          <thead>
            <tr>
              <th scope="col">{t.dash.species}</th>
              {Array.from({ length: 12 }, (_, i) => (
                <th key={i} scope="col"><abbr title={monthName(i + 1, locale)}>{monthName(i + 1, locale, 'narrow')}</abbr></th>
              ))}
              <th scope="col">{t.dash.peak}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const shares = data[i];
              const top = Math.max(...shares);
              const peak = peakMonth(shares);
              return (
                <tr key={row.key}>
                  <th scope="row">{name(row)}</th>
                  {shares.map((share, m) => (
                    <td key={m} title={`${name(row)}, ${monthName(m + 1, locale)}: ${Math.round(share * 100)}%`}>
                      <span style={{ opacity: top ? Math.max(0.05, share / top) : 0.05 }} />
                      <b className="visually-hidden">{Math.round(share * 100)}%</b>
                    </td>
                  ))}
                  <td className="season-peak">{peak ? upperFirst(monthName(peak, locale, 'short')) : '–'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {first && <p className="muted small">{t.dash.peaksIn(name(rows[0]), monthName(first, locale))}.</p>}
    </>
  );
}

/** Welke grens voor ammoniak een soort met zich meebrengt: korstmossen en mossen 1, andere planten 3, dieren geen. */
const levelOf = (row: SpeciesRow) => (row.group === 'mosses' ? AMMONIA_SENSITIVE : row.group === 'plants' ? AMMONIA_PLANTS : null);

export default function SpeciesTab({ area, period, ammonia, groundwater }: { area: Area; period: Period; ammonia?: AmmoniaLevel; groundwater?: Series }) {
  const t = useMessages();
  const locale = useLocale();
  const { lang } = usePreferences();
  // De gekozen soortgroepen staan in de URL (`groep=vogels,planten`); leeg = alle.
  const groups = Object.keys(GROUP_QUERY) as (keyof typeof GROUP_QUERY)[];
  const [params, setParams] = useSearchParams();
  const chosen = (params.get('groep') ?? '').split(',').filter((g): g is keyof typeof GROUP_QUERY => groups.includes(g as keyof typeof GROUP_QUERY));
  const setChosen = (next: (keyof typeof GROUP_QUERY)[]) => setParams((previous) => {
    const out = new URLSearchParams(previous);
    if (next.length) out.set('groep', next.join(','));
    else out.delete('groep');
    return out;
  }, { replace: true, preventScrollReset: true });
  const key = [...chosen].sort().join('+');
  const { data, error, retry } = useAsync<SpeciesList>(
    `soorten:${area.ref}:${period.from}:${period.to}:${key}`, () => loadSpecies(area, period.from, period.to, chosen),
  );

  const name = (r: SpeciesRow) => (lang === 'nl' ? r.dutch : r.english) ?? r.latin;
  const shown = data?.rows ?? [];
  const most = Math.max(1, ...shown.map((r) => r.records));

  // Soorten en waarnemingen hebben één kleur (donkergeel), ook op de kaart.
  return (
    <div className="page" style={toneStyle('bloom')}>
      <section className="section" aria-labelledby="soorten">
        <h2 id="soorten">{t.dash.speciesTitle}</h2>
        <FilterChips label={t.dash.group} all={t.dash.allGroups} value={chosen} onChange={setChosen}
          options={groups.map((g) => ({ value: g, label: t.speciesGroups[g] }))} />
        {ammonia?.basis && (
          <p className="small">
            {t.dash.ammoniaHere(ammonia.max, ammonia.basis.lichens + ammonia.basis.mosses, Math.round((ammonia.share ?? 0) * 100), ammonia.basis.since.slice(0, 4))}
          </p>
        )}
        {error && <ErrorState message={t.data.sourceError(SOURCES.gbif.name, null)} onRetry={retry} />}
        {!data && !error && <div className="loadingbox" role="status"><span className="muted small">{t.data.loadingFrom(SOURCES.gbif.name)}</span><Loading lines={8} /></div>}
        {data && !data.rows.length && <EmptyState title={t.dash.speciesTitle}>{t.dash.noSpecies}</EmptyState>}
        {data && data.rows.length > 0 && (
          <>
        <div className="grid grid-3">
          <KpiTile tone="bloom" label={t.dash.records} value={formatNumber(data.total, 0, locale)} />
          <KpiTile tone="bloom" label={t.dash.speciesTotal} value={formatNumber(data.speciesTotal, 0, locale)}>
            {fewObservations({ species: data.speciesTotal, estimate: data.estimate ?? null }) && (
              <span className="muted small">{t.dash.fewRecords(formatNumber(data.estimate!, 0, locale))}</span>
            )}
          </KpiTile>
        </div>
        <DataTable
          stack
          caption={t.dash.speciesTitle}
          sort={{ key: 'records', dir: 'desc' }}
          rows={shown}
          rowKey={(r) => String(r.key)}
          columns={[
            {
              key: 'name', label: t.dash.species,
              render: (r) => (
                <>
                  <a href={`https://www.gbif.org/species/${r.key}`} target="_blank" rel="noreferrer">{name(r)}</a>
                  {name(r) !== r.latin && <><br /><em className="muted small">{r.latin}</em></>}
                </>
              ),
            },
            { key: 'group', label: t.dash.group, render: (r) => t.speciesGroups[r.group] },
            { key: 'ammonia', label: t.dash.ammoniaColumn, align: 'right', render: (r) => { const max = levelOf(r); return max === null ? '–' : `${max} µg/m³`; } },
            {
              key: 'records', label: t.dash.records, align: 'right', sort: (r) => r.records,
              render: (r) => (
                <span className="records-share">
                  <span className="share-track" aria-hidden="true"><span style={{ inlineSize: `${Math.max(4, (r.records / most) * 100)}%` }} /></span>
                  <span>{formatNumber(r.records, 0, locale)}</span>
                </span>
              ),
            },
          ]}
        />
          </>
        )}
        <p className="small"><a href={gbifLink(area)} target="_blank" rel="noreferrer">{t.dash.onGbif}</a></p>
        <SourceInfo source={SOURCES.gbif.name} url={SOURCES.gbif.url} kind="observations" />
      </section>

      <PlantSignals area={area} groundwater={groundwater} />

      {shown.length > 0 && (
        <section className="section" aria-labelledby="seizoen">
          <h2 id="seizoen">{t.dash.seasonTitle}</h2>
          <p className="muted">{t.dash.seasonText}</p>
          <Season area={area} rows={shown.slice(0, SEASON_ROWS)} name={name} />
        </section>
      )}
    </div>
  );
}
