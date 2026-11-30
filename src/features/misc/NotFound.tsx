import { useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { Button } from '../../ui/components';

export function NotFound() {
  const t = useMessages();
  useTitle(t.notFound.title);
  return (
    <div className="page">
      <h1>{t.notFound.title}</h1>
      <p>{t.notFound.text}</p>
      <div><Button to="/">{t.notFound.home}</Button></div>
    </div>
  );
}
