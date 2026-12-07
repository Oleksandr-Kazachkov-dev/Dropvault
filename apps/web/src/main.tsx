import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import { App } from './App.tsx';
import { AuthProvider } from './auth.tsx';
import { RequireLogin } from './components/RequireLogin.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { CheckoutReturnPage } from './pages/CheckoutReturnPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { OffersPage } from './pages/OffersPage.tsx';
import { PurchasesPage } from './pages/PurchasesPage.tsx';
import { ReservationPage } from './pages/ReservationPage.tsx';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Filters are controlled inputs bound to the URL: as a transition, a URL
        change would let React snap them back to the old value first. */}
    <BrowserRouter useTransitions={false}>
      <AuthProvider>
        <Routes>
          <Route element={<App />}>
            <Route index element={<OffersPage />} />
            <Route path="login" element={<LoginPage />} />
            <Route element={<RequireLogin />}>
              <Route path="reservations/:id" element={<ReservationPage />} />
              <Route path="checkout/return" element={<CheckoutReturnPage />} />
              <Route path="purchases" element={<PurchasesPage />} />
              <Route path="admin" element={<AdminPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
