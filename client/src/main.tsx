import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './App';
import { UiProvider } from './ui';
import './styles.css';

const queryClient = new QueryClient({
  defaultOptions: {
    // Our own writes put the server's answer straight into the cache, so there's no need
    // to re-fetch whenever another component mounts. Changes from another device show up
    // when she returns to the tab (after 30 s).
    queries: { retry: 1, staleTime: 30_000 },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <UiProvider>
        <App />
      </UiProvider>
    </QueryClientProvider>
  </StrictMode>,
);
