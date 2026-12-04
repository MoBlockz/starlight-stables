import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installIpadGestureGuards, registerOfflineServiceWorker } from './platform/ipad';
import './styles.css';

installIpadGestureGuards();
registerOfflineServiceWorker();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
