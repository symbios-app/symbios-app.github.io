import { lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { periodOf } from '../../../shared/aggregate';
import { addDays } from '../../../shared/dates';
import { CAMS_EUROPE, NETHERLANDS, overlaps } from '../../../shared/region';
import { wellSourcesFor } from '../../data/live/wells';
import { STATION_MAX_KM, type ScoreTheme } from '../../../shared/score';
import { formatDate, formatNumber } from '../../charts/format';
import { useLocale, useMessages, useScoreAs } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { useHashScroll } from '../../app/useHashScroll';
import { useTitle } from '../../app/useTitle';
import { RADII, areaPath, pointRadius, pointRef, resolveArea } from '../../data/areas';
import { HISTORY_START } from '../../data/live/weather';
import { releaseText, siteLink, wdpaRelease } from '../../data/live/wdpa';
import { toggleFollowItem, useFollowItems, useMeasureItems } from '../../data/items';
import { account } from '../../data/remote/account';
import { useAccountError } from '../account/Owner';
import type { Area, Series, SpeciesRecord, ThemeId, VariableId } from '../../data/types';
import { SOURCES, THEMES, variablesOfTheme } from '../../data/variables';
import {
  Button, Loading, Segmented, Select, Spinner, StatusBadge, Tabs, statusOfScore,
} from '../../ui/components';
import AreaShape from '../areas/AreaShape';
import AnalysisTab from './AnalysisTab';
import Limits, { Warnings } from '../mine/Limits';
import Uploads from '../mine/Uploads';
import EnvironmentMap, { type MapLayer } from './EnvironmentMap';
import ManagementTab from './ManagementTab';
import Recalculate from './Recalculate';
import { ScoreYears } from './YearCompare';
import MapSection, { WellLegend } from './MapSection';
import ScorePanel from './ScorePanel';
import SoilCard from './SoilCard';
import NatureTypes from './NatureTypes';
import Questions from './Questions';
import TerrainCard from './TerrainCard';
import SurfaceWater from './SurfaceWater';
import { ConditionHeadline, RankNote, ThemeValue, useNoScoreText } from './Condition';
import { Drivers } from './Relations';
import SourceState from './SourceState';
import SpeciesTab from './SpeciesTab';
import { PlaceReferencesContext } from './references';
import VariableChart from './VariableChart';
import VariableTile, { incompleteEstimate } from './VariableTile';
import { DryTile, FrostTile } from './ClimateTiles';
import { TAB_IDS, TIME_CHOICES, periodOfTime, useDashboardState, windowOf, type StepChoice, type TabId } from './useDashboardState';
import { GROUP_OF, groupSource, today, useSources } from './useSources';
import { customScore, useHealth, useScoreSettings } from './useHealth';
import { useDefaults } from '../../data/local';
import Lazy from '../map/Lazy';
import { TONE_OF_TAB, TONE_OF_THEME, ToneChip, toneStyle } from '../../ui/tones';
import type { Group } from './useSources';

/** Welke bronnen elk thema van de score nodig heeft; water is grondwater, het weer (neerslagoverschot, wortelzone) en de rivier. */
const SCORE_GROUPS: Record<ScoreTheme, Group[]> = { air: ['air'], water: ['water', 'weather', 'river'], soil: ['weather'], climate: ['weather'] };
const SCORE_THEMES = Object.keys(SCORE_GROUPS) as ScoreTheme[];

/** Tabbladen met grafieken: daar staat de knop Weergave (stap, advieswaarde, maatregelen). */
const VIEW_TABS: TabId[] = ['biodiversity', 'water', 'soil', 'climate', 'air', 'management'];

const DetailMap = lazy(() => import('./DetailMap'));
const NO_RECORDS: SpeciesRecord[] = [];

/** Wat er per thema op de omgevingskaart kan. */
const MAP_LAYERS: Partial<Record<ThemeId, MapLayer[]>> = {
  climate: ['temperature', 'precipitation', 'wind', 'humidity'],
  air: ['ammonia', 'nitrogenDioxide', 'pm25'],
  soil: ['soilMoisture', 'soilTemperature', 'ph', 'cec'],
};

export default function DashboardRoute() {
  const { ref = '' } = useParams();
  const [params] = useSearchParams();
  const name = params.get('naam');
  const t = useMessages();
  const { data: area, error, retry } = useAsync(`gebied:${ref}:${name ?? ''}`, () => resolveArea(ref, name));
  useHashScroll();
  useTitle(area?.name ?? t.explore.title);

  if (error?.startsWith(ref)) {
    return (
      <div className="page">
        <h1>{t.area.unknown}</h1>
        <p>{t.area.unknownText}</p>
        <p><Link to="/gebieden">{t.area.back}</Link></p>
      </div>
    );
  }
  if (error) {
    // De rest van de pagina hangt aan de grens: een eigen kop, opnieuw proberen en een weg terug.
    return (
      <div className="page">
        <h1>{t.area.failedTitle}</h1>
        <p>{t.area.failedText(SOURCES.pdok.name, /429/.test(error))}</p>
        <div className="row">
          <Button onClick={retry}>{t.data.retry}</Button>
          <Button variant="secondary" to="/gebieden">{t.area.toExplore}</Button>
        </div>
      </div>
    );
  }
  if (!area) return <div className="loadingbox" role="status"><span className="muted">{t.area.loading}</span><Loading lines={8} /></div>;
  return <Dashboard key={area.ref} area={area} />;
}

/** De grens van een WDPA-gebied: de bron vraagt naam, maand en jaar van de uitgave en een link. */
function ProtectedCredit({ area }: { area: Area }) {
  const t = useMessages();
  const locale = useLocale();
  const release = useAsync('wdpa:uitgave', wdpaRelease);
  return <a href={siteLink(Number(area.ref.slice(5)))} target="_blank" rel="noreferrer">{t.area.protectedCredit(releaseText(release.data ?? null, locale))}</a>;
}

/**
 * Wat voor gebied het is en hoe groot. Een plek is een cirkel rond het gekozen punt: dat staat er, met de straal om te
 * wijzigen (de andere keuzes in de URL blijven staan).
 */
function AreaMeta({ area }: { area: Area }) {
  const t = useMessages();
  const locale = useLocale();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const radius = area.kind === 'point' ? pointRadius(area.ref) : null;
  const size = `${area.ha.toLocaleString(locale)} ${t.area.hectares}`;
  if (area.kind === 'protected') return <p className="banner-meta">{area.designation ?? t.kinds.protected}, {size}. <ProtectedCredit area={area} /></p>;
  if (radius === null) return <p className="banner-meta">{t.kinds[area.kind]}, {size}.</p>;
  const setRadius = (next: number) => {
    const rest = new URLSearchParams(params);
    rest.set('naam', area.name);
    navigate(`${areaPath(pointRef(area.centre.lat, area.centre.lon, next))}?${rest}`, { replace: true });
  };
  const options = [...new Set<number>([...RADII, radius])].sort((a, b) => a - b);
  return (
    <div className="banner-meta banner-circle">
      <span>{t.area.circle(t.explore.meters(radius), area.name)}, {size}.</span>
      <label className="field">
        <span>{t.explore.radius}</span>
        <select className="select select-small" value={radius} onChange={(e) => setRadius(Number(e.target.value))}>
          {options.map((r) => <option key={r} value={r}>{t.explore.meters(r)}</option>)}
        </select>
      </label>
    </div>
  );
}

function Actions({ area }: { area: Area }) {
  const t = useMessages();
  const follows = useFollowItems();
  const { status, groups } = account.use();
  const [error, setError] = useState<string | null>(null);
  const message = useAccountError();
  const followedBy = (groupId: string | null) => follows.some((f) => f.ref === area.ref && f.groupId === groupId);
  const isFollowed = follows.some((f) => f.ref === area.ref);
  const toggle = (groupId: string | null) => {
    setError(null);
    toggleFollowItem({ ref: area.ref, name: area.name }, follows, groupId).catch((err) => setError(message(err)));
  };
  const star = <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z" fill={isFollowed ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>;
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <div className="row no-print">
      {status === 'in' && groups.length > 0 ? (
        // Met groepen: zelf volgen en/of volgen met een groep.
        <details className="follow-menu">
          <summary className="button button-secondary">{star}{isFollowed ? t.area.following : t.area.follow}</summary>
          <fieldset className="follow-options">
            <legend className="visually-hidden">{t.account.follow}</legend>
            <label className="check">
              <input type="checkbox" checked={followedBy(null)} onChange={() => toggle(null)} />
              {t.account.followMe}
            </label>
            {groups.map((g) => (
              <label key={g.id} className="check">
                <input type="checkbox" checked={followedBy(g.id)} onChange={() => toggle(g.id)} />
                {t.account.followGroup(g.name)}
              </label>
            ))}
          </fieldset>
        </details>
      ) : (
        <Button variant="secondary" aria-pressed={isFollowed} onClick={() => toggle(null)}>
          {star}
          {isFollowed ? t.area.following : t.area.follow}
        </Button>
      )}
      <Button variant="secondary" to={`${areaPath(area.ref)}/rapport${area.kind === 'point' || area.kind === 'drawn' ? `?naam=${encodeURIComponent(area.name)}` : ''}`}>{t.report.open}</Button>
      <Button variant="secondary" onClick={() => navigator.clipboard?.writeText(window.location.href).then(() => setCopied(true), () => {})}>
        {copied ? t.area.copied : t.area.share}
      </Button>
      <span className="visually-hidden" role="status">{copied ? t.area.copied : ''}</span>
      {error && <p className="error small" role="alert">{error}</p>}
    </div>
  );
}

function Dashboard({ area }: { area: Area }) {
  const t = useMessages();
  const locale = useLocale();
  const scoreAs = useScoreAs();
  const [state, change] = useDashboardState();
  const measures = useMeasureItems(area.ref);
  // Satellietgegevens en vorst en zon pas laden op de tabbladen die ze tonen.
  const sources = useSources(area, state.well, {
    satellite: state.tab === 'biodiversity' || state.tab === 'analysis', climate: state.tab === 'climate',
  });
  const { groups, series, wells, well } = sources;

  const last = addDays(today(), -1);
  // Eén tijdkeuze stuurt alles: de toestand (dag tot jaar; langer of eigen data: het laatste jaar), tegels, kaart, soorten
  // en grafieken (zie docs/decisions/029-een-tijdkeuze.md).
  const period = useMemo(() => periodOfTime(state.time, HISTORY_START, last, state.from, state.to), [state.time, state.from, state.to, last]);
  const scoreWindow = windowOf(state.time);
  const references = useMemo(() => ({ ammonia: sources.ammonia.max }), [sources.ammonia.max]);
  const health = useHealth(series, last, scoreWindow, area.centre.lat, references, sources.stations.data);
  // Eigen luchtgrenzen of gewichten (Instellingen → Score): dat staat bij de toestand.
  const scoreSettings = useScoreSettings();
  const custom = customScore(useDefaults());

  // Biodiversiteit telt niet mee in de score en hoeft er dus niet op te wachten.
  // Welke bron hoort bij welk thema van de score; een thema rekent nog zolang zijn bron laadt.
  const pending = (theme: ScoreTheme) => {
    // Lucht wacht ook op de soorten (die bepalen de grens voor ammoniak) en op het meetstation.
    return SCORE_GROUPS[theme].some((id) => groups[id].loading || (groups[id].data === undefined && !groups[id].error))
      || (theme === 'air' && (sources.plants.loading || sources.stations.loading)) || (theme === 'water' && sources.membersLoading);
  };
  const failed = (theme: ScoreTheme) => SCORE_GROUPS[theme].some((id) => !!groups[id].error && groups[id].data === undefined);
  // Een thema dat niet meetelt (gewicht 0) hoeft de score niet op te houden.
  const settled = SCORE_THEMES.every((theme) => !scoreSettings.weights[theme] || !pending(theme));
  const score = health.score === null || !settled ? null : Math.round(health.score);
  // Het verschil met een jaar eerder, over dezelfde maatstaven (zie health().change).
  const diff = health.change === null ? null : Math.round(health.change);
  const noData = health.missing.filter((m) => !failed(m));
  const noSource = health.missing.filter(failed);
  const choose = useCallback((id: string) => change({ well: id }), [change]);
  const noScoreText = useNoScoreText();
  // Een tegel kiest de grafiek eronder; op een smal scherm schuift die even in beeld.
  const chartId = useId();
  const chartSlot = useRef<HTMLDivElement>(null);
  const pickChart = (id: VariableId) => {
    change({ chart: id });
    const still = document.documentElement.dataset.motion === 'reduce' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => chartSlot.current?.scrollIntoView?.({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }));
  };

  // Waarom een reeks leeg is: geen peilbuizen (of geen bron ervoor), geen rivier, buiten Europa geen ammoniak.
  const emptyText = (id: VariableId) => (id === 'groundwater' ? (wellSourcesFor(area.bbox).length ? t.dash.noWells : t.dash.wellsAbroad)
    : id === 'riverDischarge' ? t.dash.noRiver
    : id === 'ammonia' && !overlaps(area.bbox, CAMS_EUROPE) ? t.dash.ammoniaAbroad
      : GROUP_OF[id] === 'satellite' && sources.satelliteOff ? t.dash.satelliteOff : t.dash.noData);
  // Een extra tegel (vorst, droge periode) met de laadstand van zijn eigen bron; zonder gegevens niets.
  const extraTile = (id: VariableId, render: (s: Series) => React.ReactNode) => (
    <SourceState key={id} source={groupSource(GROUP_OF[id], area)} state={groups[GROUP_OF[id]]} height="6rem">
      {() => (series[id]?.points.length ? render(series[id]!) : null)}
    </SourceState>
  );

  // Een themablad: tegels met de stand in de gekozen periode; de gekozen tegel opent zijn grafiek eronder. Een bron die
  // laadt of uitvalt staat er één keer; een lege reeks is één regel met de reden.
  const themeContent = (theme: ThemeId) => {
    const ids = variablesOfTheme(theme);
    const withData = ids.filter((id) => series[id]?.points.length);
    const chosen = withData.find((id) => id === state.chart) ?? withData[0];
    // Een bron die laadt: naast tegels één regel; wat als laadtegel in het raster staat (vorst, droge periode) niet nog eens.
    const inGrid = theme === 'climate' && withData.length ? [GROUP_OF.minTemperature, GROUP_OF.precipitation] : [];
    const waiting = [...new Set(ids.map((id) => GROUP_OF[id]))].filter((g) => groups[g].data === undefined && !inGrid.includes(g));
    const empty = ids.filter((id) => groups[GROUP_OF[id]].data !== undefined && !series[id]?.points.length);
    return (
    <div className="page">
      <p className="theme-why">{t.why[theme]}</p>
      {theme === 'water' && wells.data && wells.data.wells.length > 0 && (
        <div className="row">
          <Select
            label={t.dash.well}
            value={well?.id ?? ''}
            onChange={choose}
            options={wells.data.wells.map((w) => ({ value: w.id, label: t.dash.wellOption(w.id, w.first.slice(0, 4), formatDate(w.last, 'month', locale)) }))}
          />
          <p className="muted small">{well && t.dash.wellNote(well.id, well.km ? formatNumber(well.km, 1, locale) : null, (well.km ?? 0) > STATION_MAX_KM)}</p>
        </div>
      )}
      {waiting.map((g) => (
        <SourceState key={g} source={groupSource(g, area)} state={groups[g]} height="6rem" compact={withData.length > 0}>{() => null}</SourceState>
      ))}
      {withData.length > 0 && (
        <div className="grid grid-4" role="group" aria-label={t.dash.tilesLabel}>
          {withData.map((id) => (
            <VariableTile key={id} series={series[id]!} period={period} selected={id === chosen} controls={chartId} onSelect={() => pickChart(id)} />
          ))}
          {theme === 'climate' && (
            <>
              {extraTile('minTemperature', (s) => <FrostTile series={s} period={period} />)}
              {extraTile('precipitation', (s) => <DryTile series={s} period={period} />)}
            </>
          )}
        </div>
      )}
      {empty.length > 0 && (
        <ul className="empty-lines">
          {empty.map((id) => <li key={id}><b>{t.variables[id].name}:</b> <span>{emptyText(id)}</span></li>)}
        </ul>
      )}
      {chosen && (
        <div id={chartId} ref={chartSlot} className="chart-slot">
          <VariableChart key={chosen} series={series[chosen]!} state={state} global={period} measures={measures}
            station={sources.stations.data?.find((m) => m.variable === chosen)} stationFailed={theme === 'air' && !!sources.stations.error}
            onYears={(years) => change({ years })} />
        </div>
      )}
      {MAP_LAYERS[theme] && (
        <EnvironmentMap area={area} layers={MAP_LAYERS[theme]!} layer={state.layer} moment={state.moment} onChange={(part) => change(part)} />
      )}
      {theme === 'water' && wells.data && wells.data.wells.length > 0 && (
        <section className="section" aria-labelledby="peilbuizen">
          <h2 id="peilbuizen">{t.dash.wellsTitle}</h2>
          <Lazy className="map map-detail">
            <DetailMap area={area} wells={wells.data.wells} selected={well?.id} records={NO_RECORDS} onWell={choose} />
          </Lazy>
          {wells.data.nearby && <p className="muted small">{t.dash.wellsNearby}</p>}
          <WellLegend />
        </section>
      )}
      {theme === 'water' && overlaps(area.bbox, NETHERLANDS) && <SurfaceWater area={area} />}
      {theme === 'biodiversity' && <NatureTypes area={area} />}
      {theme === 'soil' && <SoilCard area={area} />}
      {theme === 'soil' && <TerrainCard area={area} />}
    </div>
    );
  };

  const overview = (
    <div className="page">
      <Warnings areaRef={area.ref} series={series} />
      <section className="section" aria-labelledby="themas">
        <h2 id="themas">{t.dash.themesTitle}</h2>
        <div className="grid grid-5">
          {THEMES.map((id) => {
            const theme = health.themes.find((x) => x.theme === (id as ScoreTheme));
            const value = theme?.score == null ? null : Math.round(theme.score);
            const species = series.speciesCount?.points.at(-1);
            const few = incompleteEstimate(series.speciesCount, species);
            return (
              <button key={id} type="button" className="kpi kpi-button kpi-toned" style={toneStyle(TONE_OF_THEME[id])} onClick={() => change({ tab: id })}>
                <span className="kpi-head"><ToneChip tone={TONE_OF_THEME[id]} /><span className="kpi-label">{t.themes[id]}</span></span>
                {id === 'biodiversity' && (groups.species.loading || (groups.species.data === undefined && !groups.species.error)) ? (
                  <span className="kpi-busy"><Spinner />{t.data.loading}…</span>
                ) : id === 'biodiversity' ? (
                  <>
                    <span className="kpi-value">{species ? species.value.toLocaleString(locale) : '–'}</span>
                    <span className="muted small">{species ? `${t.variables.speciesCount.name} ${species.observed_at.slice(0, 4)}` : t.dash.noScore}</span>
                    {few !== null && <span className="muted small">{t.dash.fewRecords(few.toLocaleString(locale))}</span>}
                  </>
                ) : (
                  <>
                    {pending(id as ScoreTheme) ? (
                      <span className="kpi-busy"><Spinner />{t.dash.scoreBusyShort}…</span>
                    ) : scoreAs === 'value' ? (
                      <ThemeValue indicators={health.indicators.filter((i) => i.theme === id)} score={value} />
                    ) : (
                      <>
                        <span className="kpi-value">{value ?? '–'}<small>/ 100</small></span>
                        <RankNote indicators={health.indicators.filter((i) => i.theme === id)} />
                        <StatusBadge status={statusOfScore(value)} />
                      </>
                    )}
                    {scoreSettings.weights[id as ScoreTheme] === 0 && <span className="muted small">{t.dash.notCounted}</span>}
                  </>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <Questions area={area} onGo={(part) => change(part)} />
      <Drivers health={health} series={series} busy={!settled} references={references} latitude={area.centre.lat} />
      <MapSection area={area} period={period} wells={wells.data?.wells} nearby={wells.data?.nearby} selected={well?.id} onWell={choose} fires={sources.fires} />
      {/* De opbouw en eerdere jaren: ingeklapt, voor wie wil weten waar het oordeel vandaan komt. */}
      <ScorePanel health={health} series={series} busy={!settled} fold stations={sources.stations.data}>
        {settled && <ScoreYears series={series} until={last} window={scoreWindow} latitude={area.centre.lat} />}
      </ScorePanel>
    </div>
  );

  const content = {
    overview: () => overview,
    biodiversity: () => themeContent('biodiversity'),
    species: () => <SpeciesTab area={area} period={period} ammonia={sources.ammonia} groundwater={series.groundwater} />,
    water: () => themeContent('water'),
    soil: () => themeContent('soil'),
    climate: () => themeContent('climate'),
    air: () => themeContent('air'),
    analysis: () => <AnalysisTab series={series} areaRef={area.ref} />,
    management: () => (
      <div className="page">
        <Recalculate area={area} sources={sources} score={score} settled={settled} />
        <Limits area={area} series={series} />
        <ManagementTab areaRef={area.ref} measures={measures} series={Object.values(series)} />
        <Uploads area={area} step={state.step} />
      </div>
    ),
  }[state.tab]();

  return (
    <PlaceReferencesContext.Provider value={references}>
    <div className="page dashboard">
      <header className="banner">
        <div className="banner-text">
          <p><Link className="back-link" to="/gebieden">{t.area.back}</Link></p>
          <h1>{area.name}</h1>
          <AreaMeta area={area} />
          <Actions area={area} />
        </div>
        <div className="banner-score" data-status={settled ? statusOfScore(score) : 'unknown'}>
          <h2>{scoreAs === 'score' ? t.dash.scoreTitle : t.dash.conditionTitle}<span className="banner-window"> · {t.dash.windowColumn[scoreWindow].toLowerCase()}</span></h2>
          <ConditionHeadline health={health} score={score} diff={diff} busy={!settled}
            spinner={<div className="score-busy"><Spinner size="l" label={t.dash.scoreBusy} /><span aria-hidden="true">{t.dash.scoreBusy}…</span></div>} />
          {settled && (
            <p className="small">
              {score === null ? noScoreText(health, series) : noData.length ? t.dash.scoreMissing(noData.map((m) => t.themes[m].toLowerCase()).join(', ')) : ''}
              {noSource.length > 0 && <> {t.dash.scoreFailed(noSource.map((m) => t.themes[m].toLowerCase()).join(', '))}</>}
            </p>
          )}
          {custom && <p className="small no-print"><Link to="/instellingen#score">{t.dash.customScore}</Link></p>}
        </div>
        <div className="banner-shape" aria-hidden="true"><AreaShape area={area} size={320} /></div>
      </header>

      {/* Eén tijdkeuze voor de hele pagina: toestand, tegels, kaart, soorten en grafieken. */}
      <div className="periodbar no-print">
        <Segmented
          label={t.dash.period}
          value={state.time}
          onChange={(time) => {
            const base = state.time === 'day' ? periodOf('week', HISTORY_START, last) : period;
            change({ time, from: time === 'custom' ? base.from : '', to: time === 'custom' ? base.to : '' });
          }}
          options={TIME_CHOICES.map((value) => ({ value, label: t.dash.times[value] }))}
        />
        {state.time === 'custom' && (
          <>
            <label className="field">
              <span>{t.dash.from}</span>
              <input className="input" type="date" min={HISTORY_START} max={last} value={period.from} onChange={(e) => change({ from: e.target.value })} />
            </label>
            <label className="field">
              <span>{t.dash.to}</span>
              <input className="input" type="date" min={HISTORY_START} max={last} value={period.to} onChange={(e) => change({ to: e.target.value })} />
            </label>
          </>
        )}
        <p className="muted small num periodbar-note">
          {period.from === period.to ? formatDate(period.to, 'day', locale) : `${formatDate(period.from, 'day', locale)} – ${formatDate(period.to, 'day', locale)}`}
        </p>
        {VIEW_TABS.includes(state.tab) && (
          <details className="export view-menu">
            <summary className="button button-ghost">{t.dash.view}</summary>
            <div>
              <Select<StepChoice>
                label={t.dash.step}
                value={state.step}
                onChange={(step) => change({ step })}
                options={(['auto', 'day', 'week', 'month', 'year'] as const).map((value) => ({ value, label: t.dash.steps[value] }))}
              />
              <label className="check">
                <input type="checkbox" checked={state.reference} onChange={(e) => change({ reference: e.target.checked })} />
                {t.dash.showReference}
              </label>
              <label className="check">
                <input type="checkbox" checked={state.measures} onChange={(e) => change({ measures: e.target.checked })} />
                {t.dash.showMeasures}
              </label>
            </div>
          </details>
        )}
      </div>

      <Tabs label={t.dash.tabsLabel} value={state.tab} onChange={(tab) => change({ tab })} tabs={TAB_IDS.map((id) => ({ id, label: t.dash.tabs[id], tone: TONE_OF_TAB[id], group: id === 'biodiversity' || id === 'analysis' }))}>
        <div className="tabstack">
          {/* Een nieuwe sleutel per tabblad: de inhoud komt dan zacht binnen. */}
          <div key={state.tab} className="tab-content">{content}</div>
        </div>
      </Tabs>
    </div>
    </PlaceReferencesContext.Provider>
  );
}
