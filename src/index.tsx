import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import { App } from './App';
import { WorkspaceProvider } from './app/WorkspaceContext';
import { enableOptionalIsolation } from './lib/isolation';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root was not found.');

createRoot(container).render(
  <StrictMode>
    <WorkspaceProvider>
      <App />
    </WorkspaceProvider>
  </StrictMode>,
);

// In production, try to become cross-origin isolated so the multi-threaded
// OpenCV build can be selected. This is a no-op when headers already isolate
// the page or the browser blocks service workers.
window.setTimeout(() => {
  void enableOptionalIsolation();
}, 700);
