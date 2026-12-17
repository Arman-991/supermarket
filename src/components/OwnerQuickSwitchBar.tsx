import { Bike, Briefcase, LogOut, Package, ShieldCheck, Store } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import {
  navigateAppRoute,
  type AppPortalRoute,
} from '../utils/secretAdminUnlock';
import { signOutOwnerQuickSwitch } from '../utils/unifiedAuth';

export interface OwnerQuickSwitchBarProps {
  currentPath: AppPortalRoute;
  ownerUsername?: string;
}

const BAR_COPY = {
  ku: {
    admin: 'ئادمین',
    warehouse: 'کۆگا',
    driver: 'شۆفێر',
    investor: 'هاوبەشەکان',
    shop: 'فرۆشگا',
    signOutAria: 'دەرچوونی خاوەن کار',
  },
  ar: {
    admin: 'الإدارة',
    warehouse: 'المخزن',
    driver: 'السائق',
    investor: 'الشركاء',
    shop: 'المتجر',
    signOutAria: 'تسجيل خروج المالك',
  },
  en: {
    admin: 'Admin',
    warehouse: 'Warehouse',
    driver: 'Driver',
    investor: 'Partners',
    shop: 'Shop',
    signOutAria: 'Sign out Owner Quick-Switch',
  },
} as const;

export function OwnerQuickSwitchBar({
  currentPath,
  ownerUsername,
}: OwnerQuickSwitchBarProps) {
  const { language } = useLanguage();
  const copy = BAR_COPY[language] ?? BAR_COPY.ku;
  const dir = language === 'en' ? 'ltr' : 'rtl';

  const items: Array<{
    path: AppPortalRoute;
    label: string;
    Icon: typeof ShieldCheck;
    testId: string;
  }> = [
    { path: '/admin', label: copy.admin, Icon: ShieldCheck, testId: 'owner-switch-admin' },
    { path: '/warehouse', label: copy.warehouse, Icon: Package, testId: 'owner-switch-warehouse' },
    { path: '/driver', label: copy.driver, Icon: Bike, testId: 'owner-switch-driver' },
    { path: '/investor', label: copy.investor, Icon: Briefcase, testId: 'owner-switch-investor' },
    { path: '/', label: copy.shop, Icon: Store, testId: 'owner-switch-shop' },
  ];

  const handleSignOut = async () => {
    await signOutOwnerQuickSwitch();
    if (currentPath === '/admin') {
      navigateAppRoute('/');
    }
  };

  return (
    <nav
      dir={dir}
      aria-label="Owner quick switch"
      data-testid="owner-quick-switch-bar"
      className="sticky top-0 z-50 w-full border-b border-emerald-800/60 bg-[#052E23] text-white shadow-sm"
    >
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-2 px-2.5 py-1.5 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto no-scrollbar sm:gap-1.5">
          <span className="hidden shrink-0 items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 text-[11px] font-extrabold text-emerald-200 sm:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{ownerUsername || 'Owner'}</span>
          </span>

          {items.map(({ path, label, Icon, testId }) => {
            const active = currentPath === path;
            return (
              <button
                key={path}
                type="button"
                data-testid={testId}
                onClick={() => navigateAppRoute(path)}
                className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-extrabold transition active:scale-95 sm:px-3 sm:text-xs ${
                  active
                    ? 'bg-emerald-500 text-white shadow-xs'
                    : 'bg-white/10 text-emerald-50 hover:bg-white/20'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          data-testid="owner-switch-signout"
          aria-label={copy.signOutAria}
          title={copy.signOutAria}
          onClick={() => void handleSignOut()}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-100 transition hover:bg-rose-600 hover:text-white active:scale-95"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
