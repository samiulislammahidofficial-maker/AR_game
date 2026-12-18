import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Ignore third-party browser extension scripts (e.g. VPN/proxy extensions) attempting to overwrite read-only window.fetch
window.addEventListener(
  'error',
  (event) => {
    const src = event.filename || '';
    const stack = event.error instanceof Error ? event.error.stack || '' : '';
    const msg = event.message || '';
    const isExtension =
      src.startsWith('chrome-extension://') ||
      src.startsWith('moz-extension://') ||
      stack.includes('chrome-extension://') ||
      stack.includes('moz-extension://');
    if (isExtension && msg.includes('Cannot set property fetch')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },
  true,
);

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
