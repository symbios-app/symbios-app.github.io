/** Kleine, veilige laag om localStorage: geblokkeerde of beschadigde opslag mag de site niet breken. */
export function readStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key) as T | null;
    return value && allowed.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

export function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* opslag geblokkeerd: de keuze geldt dan alleen nu */
  }
}
