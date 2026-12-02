import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error | null;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('AppErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen flex items-center justify-center bg-[#FAFAFB] dark:bg-[#050608] text-zinc-900 dark:text-zinc-100 p-6"
        >
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-6 text-center space-y-4">
            <h1 className="text-lg font-bold">حصل مشكلة بسيطة غير متوقعة</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              اعمل ريفريش للصفحة وكل حاجة هترجع تشتغل طبيعي.
            </p>
            {this.state.error?.message && (
              <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs font-mono text-red-500 text-left overflow-auto max-h-32 dir-ltr">
                {this.state.error.message}
              </div>
            )}
            <button
              type="button"
              onClick={async () => {
                try {
                  localStorage.removeItem('rz_customer_token');
                  sessionStorage.clear();
                  if ('serviceWorker' in navigator) {
                    const regs = await navigator.serviceWorker.getRegistrations();
                    for (const r of regs) await r.unregister();
                  }
                  if ('caches' in window) {
                    const keys = await caches.keys();
                    for (const k of keys) await caches.delete(k);
                  }
                } catch {}
                window.location.reload();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              اعمل ريفريش للصفحة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);
