import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/timer.css';
import './styles/calendar.css';
import App from './App.tsx';
import { registerServiceWorker, requestPersistentStorage } from './pwa.ts';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

void requestPersistentStorage(navigator.storage);

// Only the production build has a service worker; in dev it would cache Vite's modules.
if (import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void registerServiceWorker(navigator.serviceWorker, `${import.meta.env.BASE_URL}sw.js`);
  });
}

// Dev-only console helper `seedEntries(5000)` for performance measurement.
if (import.meta.env.DEV) {
  void import('./dev/registerSeed.ts').then((module) => module.registerSeed());
}
