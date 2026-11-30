import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/',
  // Weinig werkers: deze machine heeft beperkt geheugen en de simulatie van alle gebieden is zwaar.
  test: { setupFiles: ['tests/setup.ts'], minWorkers: 1, maxWorkers: 2, testTimeout: 20_000 },
  build: {
    // Twee losse ingangen: het platform en de API-testpagina. Ze delen geen CSS, zodat een wijziging
    // aan het ene het andere niet kan breken.
    rollupOptions: { input: ['index.html', 'developers/api-test.html'] },
  },
});
