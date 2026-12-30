import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Register offline service worker safely only in secure contexts
if (typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Silently swallow SW registration errors in restricted sandboxes or older browsers
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
