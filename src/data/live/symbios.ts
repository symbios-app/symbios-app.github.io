// Onze eigen Worker: wat er aanstaat. /api/health zegt alleen óf iets werkt (geen aanroep naar buiten). Zonder Worker,
// zoals bij `vite preview`, komt er geen JSON en staat alles uit.
export type Features = { knmi?: boolean; satellite?: boolean; water?: boolean; air?: boolean; fires?: boolean };

let health: Promise<Features> | undefined;
export function workerFeatures(): Promise<Features> {
  health ??= fetch('/api/health')
    .then((r) => r.json())
    .then((h) => (h?.features ?? {}) as Features)
    .catch(() => ({}));
  return health;
}
