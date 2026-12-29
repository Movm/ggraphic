// SPDX-License-Identifier: AGPL-3.0-only
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@ggraphic/ui/fonts.css';
import '@ggraphic/ui/tokens.css';
import '@ggraphic/ui/styles.css';
import '@ggraphic/editor/styles';
// After the editor's defaults: both sit in :where(:root), so the later one wins.
import '@ggraphic/ui/editor-bridge.css';
import './fonts';
import './styles.css';
import { setTransport } from './api/client';
import { App } from './App';
import { IS_DEMO } from './demo/mode';
import { registerEditor } from './registerEditor';
import { trackFocusModality } from './ui/focusModality';

// Before anything renders: configs, commands and offscreen renders read these registers.
registerEditor();
trackFocusModality();

if (IS_DEMO) {
  const { createDemoServer } = await import('./demo/server');
  setTransport(createDemoServer());
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing in index.html');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>
);
