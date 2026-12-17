import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import 'leaflet/dist/leaflet.css';
import './index.css';

if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.isSecureContext
) {
  if (import.meta.env.DEV) {
    // Never let a stale PWA service worker intercept Vite dev modules (/src/*)
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => undefined);
    if ('caches' in window) {
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.startsWith('suppermart-shell-'))
              .map((k) => caches.delete(k))
          )
        )
        .catch(() => undefined);
    }
  } else {
    window.addEventListener(
      'load',
      () => {
        navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
          // Non-fatal: app runs normally if SW registration is unavailable
        });
      },
      { once: true }
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
