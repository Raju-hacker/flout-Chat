import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { registerSW } from 'virtual:pwa-register';
import { getRouter } from './router';
import { FirebaseProvider } from './components/FirebaseProvider';
import './index.css';

if (typeof window !== 'undefined' && import.meta.env.PROD) {
  registerSW({ immediate: true });
}

const { router, queryClient } = getRouter();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FirebaseProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </FirebaseProvider>
  </StrictMode>,
);
