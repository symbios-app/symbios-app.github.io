import { useCallback, useEffect, useState } from 'react';

type State<T> = { key: string; data?: T; error?: string };

/** Laadt iets opnieuw zodra `key` verandert; antwoorden van een eerdere vraag worden genegeerd. */
export function useAsync<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<State<T>>({ key });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    load().then(
      (data) => { if (current) setState({ key, data }); },
      (e: Error) => { if (current) setState({ key, error: e.message }); },
    );
    return () => { current = false; };
    // `load` hoort bij `key`; een nieuwe functie per render mag niet opnieuw laden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const retry = useCallback(() => {
    setState({ key });
    setAttempt((n) => n + 1);
  }, [key]);

  const fresh = state.key === key;
  return { data: fresh ? state.data : undefined, error: fresh ? state.error : undefined, loading: !fresh || (state.data === undefined && !state.error), retry };
}
