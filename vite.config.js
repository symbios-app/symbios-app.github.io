import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// symbios-app.github.io is een organisatie-site, dus hij draait op de root ("/").
export default defineConfig({
  plugins: [react()],
  base: '/',
  build: {
    // Tweede ingang: de API-verkenner op /apitest (zie docs/decisions/002-api-verkenner.md).
    rollupOptions: { input: ['index.html', 'apitest.html'] },
  },
});
