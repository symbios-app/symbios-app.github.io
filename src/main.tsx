import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
// Inter met optische maten: grote koppen krijgen de strakkere Display-vorm (zoals SF Pro Display).
import '@fontsource-variable/inter/opsz.css';
// Koppen: Fraunces met de as SOFT (ronde vorm); schuin alleen voor de slogan op de startpagina (wordt dan pas geladen).
import '@fontsource-variable/fraunces/soft.css';
import '@fontsource-variable/fraunces/soft-italic.css';
import './ui/tokens.css';
import './ui/ui.css';
import './charts/charts.css';
import './ui/dashboard.css';
import App from './app/App';
import { PreferencesProvider } from './app/preferences';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PreferencesProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </PreferencesProvider>
  </StrictMode>,
);
