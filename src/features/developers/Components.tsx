import { useState } from 'react';
import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import {
  Button, ChartFrame, DataTable, EmptyState, ErrorState, KpiTile, Loading, SampleLabel, Segmented, Select, SourceInfo,
  StaffGauge, StatusBadge, Tabs,
} from '../../ui/components';

/** Overzicht van de bouwstenen met voorbeeldwaarden, om het ontwerp te controleren. */
export default function Components() {
  const t = useMessages();
  const c = t.components;
  useTitle(c.title);
  const [tab, setTab] = useState<'a' | 'b'>('a');
  const [choice, setChoice] = useState<'1' | '2' | '3'>('1');
  const rows = [{ name: `${c.example} A`, value: 12.4 }, { name: `${c.example} B`, value: 8.1 }];
  const table = (
    <DataTable
      caption={c.table}
      rows={rows}
      rowKey={(r) => r.name}
      columns={[
        { key: 'name', label: c.example, render: (r) => r.name },
        { key: 'value', label: '°C', align: 'right', render: (r) => r.value },
      ]}
    />
  );
  return (
    <div className="page">
      <div className="page-head">
        <h1>{c.title}</h1>
        <p className="muted">{c.lead}</p>
        <SampleLabel />
      </div>
      <section className="section">
        <h2>{c.buttons}</h2>
        <div className="row">
          <Button>{c.primary}</Button>
          <Button variant="secondary">{c.secondary}</Button>
          <Button variant="ghost">{c.secondary}</Button>
          <Button disabled>{c.primary}</Button>
        </div>
      </section>
      <section className="section">
        <h2>{c.status}</h2>
        <div className="row">
          {(['good', 'attention', 'poor', 'unknown'] as const).map((s) => <StatusBadge key={s} status={s} />)}
        </div>
      </section>
      <section className="section">
        <h2>{c.tiles}</h2>
        <div className="grid grid-4">
          <KpiTile label={c.example} value="82" unit="/ 100" trend="up" status="good" />
          <KpiTile label={c.example} value="54" unit="/ 100" trend="flat" status="attention" />
          <KpiTile label={c.example} value="31" unit="/ 100" trend="down" status="poor" />
          <KpiTile label={c.example} value="–" status="unknown" />
        </div>
      </section>
      <section className="section">
        <h2>{c.gauge}</h2>
        <div className="grid grid-3">
          <StaffGauge score={82} />
          <StaffGauge score={54} />
          <StaffGauge score={null} />
        </div>
      </section>
      <section className="section">
        <h2>{c.controls}</h2>
        <div className="row">
          <Segmented label={c.controls} value={choice} onChange={setChoice} options={[{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]} />
          <Select label={c.example} value={choice} onChange={setChoice} options={[{ value: '1', label: `${c.example} 1` }, { value: '2', label: `${c.example} 2` }, { value: '3', label: `${c.example} 3` }]} />
        </div>
      </section>
      <section className="section">
        <h2>{c.tabs}</h2>
        <Tabs label={c.tabs} value={tab} onChange={setTab} tabs={[{ id: 'a', label: `${c.example} A` }, { id: 'b', label: `${c.example} B` }]}>
          <p>{tab === 'a' ? `${c.example} A` : `${c.example} B`}</p>
        </Tabs>
      </section>
      <section className="section">
        <h2>{c.table}</h2>
        <ChartFrame title={c.table} table={table} footer={<SourceInfo source={c.example} updated="2026-11-01" tier={3} simulated />}>
          {table}
        </ChartFrame>
      </section>
      <section className="section">
        <h2>{c.states}</h2>
        <div className="grid grid-3">
          <Loading />
          <EmptyState title={c.emptyTitle}>{c.emptyText}</EmptyState>
          <ErrorState message={c.errorText} onRetry={() => {}} />
        </div>
      </section>
    </div>
  );
}
