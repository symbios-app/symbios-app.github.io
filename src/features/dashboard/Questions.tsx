// Wat je met de gegevens kunt, als vragen: een ingang voor wie geen natuurexpert is. Elke vraag opent het tabblad (en de
// grafiek) met het antwoord, of de vergelijking.
import { Link } from 'react-router';
import { useMessages } from '../../app/preferences';
import type { Area } from '../../data/types';
import type { DashboardState } from './useDashboardState';

type Question = { id: Exclude<keyof ReturnType<typeof useMessages>['ask'], 'title'>; go: Partial<DashboardState> };

const QUESTIONS: Question[] = [
  { id: 'drought', go: { tab: 'water', chart: 'groundwater' } },
  { id: 'fire', go: { tab: 'climate', chart: 'fireRisk' } },
  { id: 'nitrogen', go: { tab: 'air', chart: 'ammonia' } },
  { id: 'species', go: { tab: 'species' } },
  { id: 'types', go: { tab: 'biodiversity' } },
];

export default function Questions({ area, onGo }: { area: Area; onGo: (part: Partial<DashboardState>) => void }) {
  const t = useMessages();
  const a = t.ask;
  // Een plek of tekening reist met haar naam mee, zoals elders.
  const own = area.kind === 'point' || area.kind === 'drawn';
  const compare = `/vergelijken?plek=${encodeURIComponent(own ? `${area.ref}!${area.name}` : area.ref)}`;
  return (
    <section className="section" aria-labelledby="vragen">
      <h2 id="vragen">{a.title}</h2>
      <ul className="questions">
        {QUESTIONS.map((q) => (
          <li key={q.id}><button type="button" className="question" onClick={() => onGo(q.go)}>{a[q.id]}</button></li>
        ))}
        <li><Link className="question" to={compare}>{a.compare}</Link></li>
      </ul>
    </section>
  );
}
