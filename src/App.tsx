import { Suspense, useCallback, useEffect, useState } from 'react';
import {
  VideoSplashScreen,
  shouldShowSplashOnLaunch,
} from './components/VideoSplashScreen';
import { APP_CONFIG } from './config/appConfig';
import { FlyToBasketProvider } from './context/FlyToBasketContext';
import { SeasonalMaskProvider } from './context/SeasonalMaskContext';
import { StoreConfigProvider } from './context/StoreConfigContext';
import {
  APP_NAVIGATE_EVENT,
  TEAM_LOGIN_MODAL_EVENT,
  navigateAppRoute,
  type AppPortalRoute,
} from './utils/secretAdminUnlock';
import {
  DEFAULT_THEME_COLOR,
  syncDocumentThemeColor,
} from './utils/themeColor';
import {
  OWNER_AUTH_CHANGED_EVENT,
  loadActiveOwnerAuthSession,
} from './utils/unifiedAuthSession';

import { lazyWithRetry } from './utils/lazyWithRetry';

const CustomerApp = lazyWithRetry(
  () => import('./CustomerApp').then((m) => ({ default: m.CustomerApp })),
  'CustomerApp'
);
const AdminApp = lazyWithRetry(() => import('./admin/AdminApp'), 'AdminApp');
const DriverApp = lazyWithRetry(
  () => import('./pages/DriverApp'),
  'DriverApp'
);
const WarehouseApp = lazyWithRetry(
  () => import('./pages/WarehouseApp'),
  'WarehouseApp'
);
const InvestorPortalApp = lazyWithRetry(
  () => import('./pages/InvestorPortalApp'),
  'InvestorPortalApp'
);
const TeamLoginModal = lazyWithRetry(
  () =>
    import('./components/TeamLoginModal').then((m) => ({
      default: m.TeamLoginModal,
    })),
  'TeamLoginModal'
);
const OwnerQuickSwitchBar = lazyWithRetry(
  () =>
    import('./components/OwnerQuickSwitchBar').then((m) => ({
      default: m.OwnerQuickSwitchBar,
    })),
  'OwnerQuickSwitchBar'
);

function isAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname;
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

function isDriverPath(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname;
  return pathname === '/driver' || pathname.startsWith('/driver/');
}

function isWarehousePath(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname;
  return pathname === '/warehouse' || pathname.startsWith('/warehouse/');
}

function isInvestorPath(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname;
  return pathname === '/investor' || pathname.startsWith('/investor/');
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(isAdminPath);
  const [isDriverRoute, setIsDriverRoute] = useState<boolean>(isDriverPath);
  const [isWarehouseRoute, setIsWarehouseRoute] = useState<boolean>(isWarehousePath);
  const [isInvestorRoute, setIsInvestorRoute] = useState<boolean>(isInvestorPath);
  const [teamLoginOpen, setTeamLoginOpen] = useState<boolean>(false);
  const [ownerSession, setOwnerSession] = useState(() =>
    loadActiveOwnerAuthSession()
  );
  const [showSplash, setShowSplash] = useState<boolean>(
    () =>
      !isAdminPath() &&
      !isDriverPath() &&
      !isWarehousePath() &&
      !isInvestorPath() &&
      shouldShowSplashOnLaunch()
  );

  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
  }, []);

  useEffect(() => {
    const syncRoute = () => {
      const admin = isAdminPath();
      const driver = isDriverPath();
      const warehouse = isWarehousePath();
      const investor = isInvestorPath();
      setIsAdminRoute(admin);
      setIsDriverRoute(driver);
      setIsWarehouseRoute(warehouse);
      setIsInvestorRoute(investor);
      if (admin || driver || warehouse || investor) setShowSplash(false);
    };
    const handleOpenTeamLogin = () => {
      setTeamLoginOpen(true);
    };
    const syncOwnerSession = () => {
      setOwnerSession(loadActiveOwnerAuthSession());
    };

    window.addEventListener('popstate', syncRoute);
    window.addEventListener(APP_NAVIGATE_EVENT, syncRoute);
    window.addEventListener(TEAM_LOGIN_MODAL_EVENT, handleOpenTeamLogin);
    window.addEventListener(OWNER_AUTH_CHANGED_EVENT, syncOwnerSession);
    window.addEventListener('storage', syncOwnerSession);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener(APP_NAVIGATE_EVENT, syncRoute);
      window.removeEventListener(TEAM_LOGIN_MODAL_EVENT, handleOpenTeamLogin);
      window.removeEventListener(OWNER_AUTH_CHANGED_EVENT, syncOwnerSession);
      window.removeEventListener('storage', syncOwnerSession);
    };
  }, []);

  useEffect(() => {
    if (isAdminRoute || isDriverRoute || isWarehouseRoute || isInvestorRoute) {
      syncDocumentThemeColor(DEFAULT_THEME_COLOR);
    }
  }, [isAdminRoute, isDriverRoute, isWarehouseRoute, isInvestorRoute]);

  useEffect(() => {
    let pending = false;
    try {
      pending =
        sessionStorage.getItem('suppermart_google_redirect_pending') === '1';
    } catch {
      pending = false;
    }
    if (!pending) return;

    void import('./utils/ownerSecurity').then(async (m) => {
      try {
        const result = await m.handlePendingGoogleOwnerRedirect();
        if (result?.ok) {
          setOwnerSession(loadActiveOwnerAuthSession());
          navigateAppRoute('/admin');
        }
      } catch {
        // Unauthorized redirect sign-in was signed out and cleared by verifyOwnerSession
      }
    });
  }, []);

  const currentRoute: AppPortalRoute = isAdminRoute
    ? '/admin'
    : isWarehouseRoute
      ? '/warehouse'
      : isDriverRoute
        ? '/driver'
        : isInvestorRoute
          ? '/investor'
          : '/';

  const ownerQuickSwitchBar = ownerSession && !showSplash ? (
    <Suspense fallback={null}>
      <OwnerQuickSwitchBar
        currentPath={currentRoute}
        ownerUsername={ownerSession.username}
      />
    </Suspense>
  ) : null;

  const teamLoginModal = teamLoginOpen ? (
    <Suspense fallback={null}>
      <TeamLoginModal
        isOpen={teamLoginOpen}
        onClose={() => setTeamLoginOpen(false)}
      />
    </Suspense>
  ) : null;

  if (isAdminRoute) {
    return (
      <StoreConfigProvider>
        <SeasonalMaskProvider>
          {ownerQuickSwitchBar}
          <Suspense
            fallback={
              <div className="flex min-h-dvh items-center justify-center bg-[#F6F7F5] p-6">
                <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#E4E7E2] border-t-[#15663C]" />
              </div>
            }
          >
            <AdminApp />
          </Suspense>
          {teamLoginModal}
        </SeasonalMaskProvider>
      </StoreConfigProvider>
    );
  }

  if (isDriverRoute) {
    return (
      <StoreConfigProvider>
        {ownerQuickSwitchBar}
        <Suspense
          fallback={
            <div className="flex min-h-dvh items-center justify-center bg-[#F4F7F5] p-6">
              <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#E4E7E2] border-t-[#15663C]" />
            </div>
          }
        >
          <DriverApp />
        </Suspense>
        {teamLoginModal}
      </StoreConfigProvider>
    );
  }

  if (isWarehouseRoute) {
    return (
      <StoreConfigProvider>
        {ownerQuickSwitchBar}
        <Suspense
          fallback={
            <div className="flex min-h-dvh items-center justify-center bg-[#F4F7F5] p-6">
              <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#E4E7E2] border-t-[#15663C]" />
            </div>
          }
        >
          <WarehouseApp />
        </Suspense>
        {teamLoginModal}
      </StoreConfigProvider>
    );
  }

  if (isInvestorRoute) {
    return (
      <StoreConfigProvider>
        {ownerQuickSwitchBar}
        <Suspense
          fallback={
            <div className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] p-6">
              <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#E2E8F0] border-t-[#2E6F40]" />
            </div>
          }
        >
          <InvestorPortalApp />
        </Suspense>
        {teamLoginModal}
      </StoreConfigProvider>
    );
  }

  return (
    <StoreConfigProvider>
      <SeasonalMaskProvider>
        <FlyToBasketProvider>
          {ownerQuickSwitchBar}
          {showSplash && <VideoSplashScreen onFinish={handleSplashFinish} />}
          <Suspense
            fallback={
              <div className="flex min-h-dvh flex-col items-center justify-center bg-[#0B8B4E] p-6">
                <img
                  src={APP_CONFIG.logoUrl}
                  alt={APP_CONFIG.brandName}
                  className="h-20 w-20 rounded-2xl object-cover shadow-lg ring-2 ring-white/25"
                />
              </div>
            }
          >
            <CustomerApp splashDone={!showSplash} />
          </Suspense>
          {teamLoginModal}
        </FlyToBasketProvider>
      </SeasonalMaskProvider>
    </StoreConfigProvider>
  );
}
