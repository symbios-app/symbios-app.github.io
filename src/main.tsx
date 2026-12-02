import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
// Inter met optische maten: grote koppen krijgen de strakkere Display-vorm (zoals SF Pro Display).
import '@fontsource-variable/inter/opsz.css';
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
