import { Suspense, lazy, useEffect, useState } from 'react';
import {
  SplashScreen,
  shouldShowSplashOnLaunch,
} from './components/SplashScreen';
import { APP_CONFIG } from './config/appConfig';
import { FlyToBasketProvider } from './context/FlyToBasketContext';
import { APP_NAVIGATE_EVENT } from './utils/secretAdminUnlock';
import {
  DEFAULT_THEME_COLOR,
  syncDocumentThemeColor,
} from './utils/themeColor';

const CustomerApp = lazy(() =>
  import('./CustomerApp').then((m) => ({ default: m.CustomerApp }))
);
const AdminApp = lazy(() => import('./admin/AdminApp'));

function isAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname;
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(isAdminPath);
  const [showSplash, setShowSplash] = useState<boolean>(
    () => !isAdminPath() && shouldShowSplashOnLaunch()
  );

  useEffect(() => {
    const syncRoute = () => {
      const admin = isAdminPath();
      setIsAdminRoute(admin);
      if (admin) setShowSplash(false);
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener(APP_NAVIGATE_EVENT, syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener(APP_NAVIGATE_EVENT, syncRoute);
    };
  }, []);

  useEffect(() => {
    if (isAdminRoute) {
      syncDocumentThemeColor(DEFAULT_THEME_COLOR);
    }
  }, [isAdminRoute]);

  if (isAdminRoute) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-[#F6F7F5] p-6">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#E4E7E2] border-t-[#15663C]" />
          </div>
        }
      >
        <AdminApp />
      </Suspense>
    );
  }

  return (
    <FlyToBasketProvider>
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      <Suspense
        fallback={
          <div className="flex min-h-dvh flex-col items-center justify-center bg-[#073F28] p-6">
            <img
              src={APP_CONFIG.logoUrl}
              alt={APP_CONFIG.brandName}
              className="h-20 w-20 rounded-2xl object-cover shadow-lg ring-2 ring-white/20"
            />
          </div>
        }
      >
        <CustomerApp splashDone={!showSplash} />
      </Suspense>
    </FlyToBasketProvider>
  );
}
