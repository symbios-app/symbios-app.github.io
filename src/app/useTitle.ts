import { useEffect } from 'react';

/** Titel van het browsertabblad per pagina. */
export function useTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} – Symbios` : 'Symbios';
  }, [title]);
}
