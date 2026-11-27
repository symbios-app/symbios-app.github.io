import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// symbios-app.github.io is een organisatie-site, dus hij draait op de root ("/").
export default defineConfig({
  plugins: [react()],
  base: '/',
});
