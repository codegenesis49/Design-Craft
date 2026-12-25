import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import '@xyflow/react/dist/style.css';
import './reading/colour';
import './styles.css';
import './enhancements.css';
import App from './App';
import { startAuth } from './auth/startup';
import { AuthGate } from './auth/AuthGate';
import { PageBoundary } from './shared/updates';

const root = ReactDOM.createRoot(document.getElementById('root')!);
root.render(
  <main className="auth-card">
    {/* Keeps this holding text out of Google's description of the site. */}
    <div data-nosnippet="">
      <p role="status">Checking your session…</p>
    </div>
  </main>,
);

void startAuth().then((client) => {
  root.render(
    <React.StrictMode>
      <HashRouter>
        <PageBoundary>
          <AuthGate authClient={client}>
            <App />
          </AuthGate>
        </PageBoundary>
      </HashRouter>
    </React.StrictMode>,
  );
});
