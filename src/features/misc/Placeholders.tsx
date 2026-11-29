import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { Button, EmptyState } from '../../ui/components';

export function Building({ page }: { page: 'areas' | 'compare' | 'mine' | 'methodology' }) {
  const t = useMessages();
  const title = t.nav[page];
  useTitle(title);
  return (
    <div className="page">
      <h1>{title}</h1>
      <EmptyState title={t.building.title} action={<Button variant="secondary" to="/">{t.building.back}</Button>}>
        {t.building[page]}
      </EmptyState>
    </div>
  );
}

export function NotFound() {
  const t = useMessages();
  useTitle(t.notFound.title);
  return (
    <div className="page">
      <h1>{t.notFound.title}</h1>
      <p>{t.notFound.text}</p>
      <div><Button to="/">{t.building.back}</Button></div>
    </div>
  );
}
