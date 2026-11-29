import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/',
  test: { setupFiles: ['tests/setup.ts'] },
  build: {
    // Twee losse ingangen: het platform en de API-testpagina. Ze delen geen CSS, zodat een wijziging
    // aan het ene het andere niet kan breken.
    rollupOptions: { input: ['index.html', 'developers/api-test.html'] },
  },
});
