// Order matters: base styles, then the UI kit, then layout (feature styles load with their features).
import './app/styles/global.css';
import './components/ui/ui.css';
import './app/styles/layout.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { AppProvider } from './app/provider';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <App />
    </AppProvider>
  </StrictMode>,
);
