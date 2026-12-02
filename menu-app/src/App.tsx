import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from './lib/i18n';
import { Layout } from './components/Layout';
import { Suspense, lazy } from 'react';

// Lazy load pages for code splitting
const HomePage = lazy(() => import('./pages/HomePage').then(m => ({ default: m.HomePage })));
const MenuPage = lazy(() => import('./pages/MenuPage').then(m => ({ default: m.MenuPage })));
const CartPage = lazy(() => import('./pages/CartPage').then(m => ({ default: m.CartPage })));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage').then(m => ({ default: m.CheckoutPage })));

function AppContent() {
  return (
    <Routes>
      <Route path="/" element={
        <Layout>
          <Suspense fallback={<PageSkeleton />}>
            <HomePage />
          </Suspense>
        </Layout>
      } />
      <Route path="/menu" element={
        <Layout>
          <Suspense fallback={<PageSkeleton />}>
            <MenuPage />
          </Suspense>
        </Layout>
      } />
      <Route path="/cart" element={
        <Layout>
          <Suspense fallback={<PageSkeleton />}>
            <CartPage />
          </Suspense>
        </Layout>
      } />
      <Route path="/checkout" element={
        <Layout>
          <Suspense fallback={<PageSkeleton />}>
            <CheckoutPage />
          </Suspense>
        </Layout>
      } />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="h-8 bg-dark-100 rounded-xl w-1/3" />
      <div className="h-12 bg-dark-100 rounded-xl" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="h-64 bg-dark-100 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <I18nextProvider i18n={i18n}>
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </I18nextProvider>
  );
}