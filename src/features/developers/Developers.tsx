import { Link } from 'react-router';
import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { Card, DataTable } from '../../ui/components';

/** Aparte ingang (geen route van deze app), dus een gewone link die de pagina laadt. */
export const API_TEST_PATH = '/developers/api-test';

export default function Developers() {
  const t = useMessages();
  const d = t.developers;
  useTitle(d.title);
  const routes = [
    { route: 'GET /api/health', text: d.health, cache: d.none },
    { route: 'GET /api/knmi/stations', text: d.stations, cache: d.days(30) },
    { route: 'GET /api/knmi/nearest?lat=51.57&lon=5.27', text: d.nearest, cache: d.minutes(10) },
    { route: 'GET /api/knmi/daily?station=…&from=2026-10-01&to=2026-10-31', text: d.daily, cache: d.days(30) },
    { route: 'GET /api/knmi/wms?layer=neerslag', text: d.wms, cache: d.days(1) },
  ];
  return (
    <div className="page">
      <div className="page-head">
        <h1>{d.title}</h1>
        <p className="muted">{d.lead}</p>
      </div>
      <Card title={d.testTitle} level={2}>
        <p>{d.testText}</p>
        <div><a className="button button-primary" href={API_TEST_PATH}>{d.testOpen}</a></div>
      </Card>
      <section className="section" aria-labelledby="routes">
        <h2 id="routes">{d.apiTitle}</h2>
        <DataTable
          stack
          caption={d.apiTitle}
          rows={routes}
          rowKey={(r) => r.route}
          columns={[
            { key: 'route', label: d.route, render: (r) => <code>{r.route}</code> },
            { key: 'text', label: d.description, render: (r) => r.text },
            { key: 'cache', label: d.cache, render: (r) => r.cache },
          ]}
        />
        <p className="muted small">{d.knmiNote}</p>
      </section>
      <p><Link to="/developers/componenten">{d.components}</Link></p>
    </div>
  );
}
