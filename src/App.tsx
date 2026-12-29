import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import type { AdminStatus, Product } from './types.ts';
import { fetchAdminStatus, fetchProducts, logoutAdmin } from './utils/api.ts';
import { SYNC_CHANNEL_NAME } from './utils/store.ts';
import { AmbientBackdrop } from './components/AmbientBackdrop.tsx';
import { Navbar } from './components/Navbar.tsx';
import { StorefrontView } from './components/StorefrontView.tsx';
import { AdminAuthGate } from './components/AdminAuthGate.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';

type AppRoute = 'store' | 'admin';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error';
}

function getInitialRoute(): AppRoute {
  if (typeof window === 'undefined') return 'store';
  return window.location.pathname.startsWith('/admin') ? 'admin' : 'store';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(getInitialRoute);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);

  // Admin auth token stays strictly in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatus | null>(null);
  const [checkingAdmin, setCheckingAdmin] = useState(false);

  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ id: Date.now(), text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadProducts = useCallback(async () => {
    setLoadingProducts(true);
    setProductsError(null);
    try {
      const list = await fetchProducts();
      setProducts(list);
    } catch (err) {
      setProductsError(err instanceof Error ? err.message : 'Could not load store catalog.');
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const refreshAdminStatus = useCallback(async (token: string | null) => {
    setCheckingAdmin(true);
    try {
      const status = await fetchAdminStatus(token);
      setAdminStatus(status);
      if (token && !status.authenticated) {
        setAdminToken(null);
      }
    } catch {
      setAdminStatus({
        configured: true,
        setupRequired: false,
        authenticated: false,
        envConfigured: false,
      });
    } finally {
      setCheckingAdmin(false);
    }
  }, []);

  // Load initial catalog
  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  // Listen for browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname.startsWith('/admin') ? 'admin' : 'store');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Cross-tab real-time sync when admin modifies products
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    channel.onmessage = () => {
      void loadProducts();
    };
    return () => channel.close();
  }, [loadProducts]);

  // Check admin status whenever visiting /admin
  useEffect(() => {
    if (route === 'admin') {
      void refreshAdminStatus(adminToken);
    }
  }, [route, adminToken, refreshAdminStatus]);

  const broadcastUpdate = () => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    channel.postMessage({ type: 'products-updated', at: Date.now() });
    channel.close();
  };

  const navigateToStore = (sectionId?: string) => {
    if (route !== 'store') {
      window.history.pushState({}, '', '/');
      setRoute('store');
      void loadProducts();
    }
    if (sectionId) {
      window.setTimeout(() => {
        if (sectionId === 'top') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }
      }, 60);
    }
  };

  const navigateToAdmin = () => {
    if (route !== 'admin') {
      window.history.pushState({}, '', '/admin');
      setRoute('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAuthenticated = (token: string) => {
    setAdminToken(token);
    setAdminStatus({
      configured: true,
      setupRequired: false,
      authenticated: true,
      envConfigured: adminStatus?.envConfigured ?? false,
    });
    notify('Admin dashboard unlocked.', 'success');
  };

  const handleLogout = async () => {
    try {
      await logoutAdmin(adminToken);
    } catch {
      // Clear local session regardless
    }
    setAdminToken(null);
    await refreshAdminStatus(null);
    notify('Signed out of Admin Dashboard.', 'success');
    navigateToStore('top');
  };

  const handleProductsChanged = (updated: Product[]) => {
    setProducts(updated);
    broadcastUpdate();
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#05060a] text-slate-100">
      <AmbientBackdrop />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar
          route={route}
          isAdminAuthenticated={Boolean(adminToken)}
          onNavigateStore={navigateToStore}
          onNavigateAdmin={navigateToAdmin}
        />

        <main className="flex-1">
          {route === 'store' ? (
            <StorefrontView
              products={products}
              loading={loadingProducts}
              error={productsError}
              onRetry={() => void loadProducts()}
              onNavigateAdmin={navigateToAdmin}
            />
          ) : checkingAdmin && !adminStatus ? (
            <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md items-center justify-center px-5">
              <p className="text-sm text-slate-400">Checking admin access...</p>
            </div>
          ) : adminToken && adminStatus?.authenticated ? (
            <AdminDashboard
              token={adminToken}
              products={products}
              onProductsChanged={handleProductsChanged}
              onLogout={() => void handleLogout()}
              onNotify={notify}
            />
          ) : (
            <AdminAuthGate
              status={
                adminStatus || {
                  configured: true,
                  setupRequired: false,
                  authenticated: false,
                  envConfigured: false,
                }
              }
              onAuthenticated={handleAuthenticated}
              onBackToStore={() => navigateToStore('top')}
            />
          )}
        </main>
      </div>

      {/* Transient toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`glass-panel modal-enter fixed right-5 bottom-5 z-50 flex max-w-sm items-center gap-3 rounded-xl px-4 py-3 text-sm ${
            toast.tone === 'error'
              ? 'border-rose-500/35 text-rose-100'
              : 'border-emerald-500/35 text-emerald-100'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
            className="cursor-pointer rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
