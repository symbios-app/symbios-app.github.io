// Node 22+ heeft een eigen, zonder bestand onbruikbare `localStorage` die die van jsdom verdringt.
// In de browsertests gebruiken we daarom een eenvoudige opslag in het geheugen.
if (typeof document !== 'undefined') {
  const data = new Map<string, string>();
  const storage: Storage = {
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
    clear: () => data.clear(),
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  window.scrollTo = () => {};
}
