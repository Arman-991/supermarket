import { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types/grocery';

const DISMISS_STORAGE_KEY = 'suppermart_install_banner_dismissed_v1';

interface InstallAppPromptProps {
  language: Language;
  /** Render compact pill/card on Radial Hub (dismissible) or permanent card in Profile */
  variant?: 'hub' | 'profile';
}

const INSTALL_COPY: Record<
  Language,
  {
    hubPill: string;
    hubSubtitle: string;
    dismissAria: string;
    iosModalTitle: string;
    iosModalSubtitle: string;
    iosStep1Prefix: string;
    iosStep1Bold: string;
    iosStep1Suffix: string;
    iosStep2Prefix: string;
    iosStep2Bold: string;
    iosStep2Suffix: string;
    browserMenuHint: string;
    closeBtn: string;
  }
> = {
  ku: {
    hubPill: 'دابەزاندنی ئەپ (کەمتر لە 2 MB)',
    hubSubtitle: 'کردنەوەی خێرا و ئاگادارکردنەوەی گەیشتنی داواکاری بێ پلەی ستۆر',
    dismissAria: 'داخستن',
    iosModalTitle: `دابەزاندنی ${APP_CONFIG.brandName} لەسەر ئایفۆن`,
    iosModalSubtitle:
      'بۆ کردنەوەی تەواو-شاشە و وەرگرتنی ئاگادارکردنەوەی گەیشتنی داواکاری:',
    iosStep1Prefix: '١) پەنجە بنێ بە ئایکۆنی ',
    iosStep1Bold: 'Share',
    iosStep1Suffix: ' لە خوارەوەی Safari.',
    iosStep2Prefix: '٢) هەڵبژێرە ',
    iosStep2Bold: 'Add to Home Screen',
    iosStep2Suffix: ' بۆ زیادکردنی ئەپەکە بۆ سەر شاشە.',
    browserMenuHint:
      'لە مینیوی براوزەرەکەت هەڵبژێرە «Install app» یان «Add to Home screen».',
    closeBtn: 'تێگەیشتم',
  },
  ar: {
    hubPill: 'تثبيت التطبيق (أقل من 2 MB)',
    hubSubtitle: 'فتح سريع بملء الشاشة وإشعارات وصول الطلب بدون متجر',
    dismissAria: 'إغلاق',
    iosModalTitle: `تثبيت ${APP_CONFIG.brandName} على آيفون`,
    iosModalSubtitle:
      'لتفعيل وضع الشاشة الكاملة وإشعارات وصول الطلبات فوراً:',
    iosStep1Prefix: '١) اضغط على أيقونة ',
    iosStep1Bold: 'Share (مشاركة)',
    iosStep1Suffix: ' أسفل متصفح Safari.',
    iosStep2Prefix: '٢) اختر ',
    iosStep2Bold: 'Add to Home Screen',
    iosStep2Suffix: ' لإضافة التطبيق إلى الشاشة الرئيسية.',
    browserMenuHint:
      'من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».',
    closeBtn: 'حسناً',
  },
  en: {
    hubPill: 'Install App (Light • <2 MB)',
    hubSubtitle: 'Full-screen speed & Order Delivered alerts — no App Store needed',
    dismissAria: 'Dismiss install banner',
    iosModalTitle: `Install ${APP_CONFIG.brandName} on iPhone`,
    iosModalSubtitle:
      'Unlock full-screen mode & instant Order Delivered push notifications:',
    iosStep1Prefix: '1) Tap the ',
    iosStep1Bold: 'Share',
    iosStep1Suffix: ' icon at the bottom of Safari.',
    iosStep2Prefix: '2) Tap ',
    iosStep2Bold: 'Add to Home Screen',
    iosStep2Suffix: ' to install directly onto your Home Screen.',
    browserMenuHint:
      'Open your browser menu and choose "Install app" or "Add to Home screen".',
    closeBtn: 'Got it',
  },
};

function readDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function InstallAppPrompt({
  language,
  variant = 'hub',
}: InstallAppPromptProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() =>
    variant === 'hub' ? readDismissed() : false
  );
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Never render if already running in standalone / fullscreen installed mode
  if (isInstalled) {
    return null;
  }

  // On Hub, hide if user dismissed for this session
  if (variant === 'hub' && dismissed) {
    return null;
  }

  const copy = INSTALL_COPY[language];

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // ignore storage restrictions
    }
  };

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  const guideModal = showGuideModal ? (
    <div
      data-testid="install-guide-modal"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="snap-install-guide-title"
      onClick={() => setShowGuideModal(false)}
    >
      <div
        className="w-full max-w-sm rounded-t-3xl border border-emerald-100 bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-[#15803D]">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3
              id="snap-install-guide-title"
              className="font-display text-base font-bold text-[#0F172A]"
            >
              {copy.iosModalTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowGuideModal(false)}
            aria-label={copy.dismissAria}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#475569] hover:bg-slate-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#475569]">
          {copy.iosModalSubtitle}
        </p>

        {isIOS ? (
          <ol className="mt-4 space-y-3">
            <li className="flex items-start gap-3 rounded-xl border border-slate-100 bg-[#F8FAFC] p-3 text-xs leading-relaxed text-slate-700">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#15803D] shadow-xs">
                <Share className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                {copy.iosStep1Prefix}
                <strong className="font-bold text-[#0F172A]">
                  {copy.iosStep1Bold}
                </strong>
                {copy.iosStep1Suffix}
              </span>
            </li>
            <li className="flex items-start gap-3 rounded-xl border border-slate-100 bg-[#F8FAFC] p-3 text-xs leading-relaxed text-slate-700">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#15803D] shadow-xs">
                <PlusSquare className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                {copy.iosStep2Prefix}
                <strong className="font-bold text-[#0F172A]">
                  {copy.iosStep2Bold}
                </strong>
                {copy.iosStep2Suffix}
              </span>
            </li>
          </ol>
        ) : (
          <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3.5 text-xs leading-relaxed text-emerald-900">
            {copy.browserMenuHint}
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowGuideModal(false)}
          className="mt-5 min-h-[46px] w-full rounded-xl bg-[#15803D] text-sm font-bold text-white transition-colors hover:bg-[#16A34A] active:scale-[0.98]"
        >
          {copy.closeBtn}
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'profile') {
    return (
      <>
        <button
          type="button"
          data-testid="profile-install-app-btn"
          onClick={() => void handlePrimaryClick()}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#15803D] bg-emerald-50 px-4 text-sm font-bold text-[#15803D] transition-colors hover:bg-emerald-100 active:scale-[0.98] whitespace-nowrap"
        >
          {isIOS && !isInstallable ? (
            <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{copy.hubPill}</span>
        </button>
        {guideModal}
      </>
    );
  }

  return (
    <>
      <div
        data-testid="hub-install-app-banner"
        className="mx-auto mt-2 flex w-full max-w-md items-center justify-between gap-2 rounded-2xl border border-emerald-200/90 bg-white/95 px-3 py-2 shadow-[0_6px_20px_rgba(21,128,61,0.12)] backdrop-blur-sm lg:mx-0"
      >
        <button
          type="button"
          data-testid="hub-install-app-btn"
          onClick={() => void handlePrimaryClick()}
          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#15803D] text-white shadow-xs">
            <Download className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-display text-xs font-extrabold text-[#0F172A]">
              {copy.hubPill}
            </span>
            <span className="block truncate text-[11px] font-medium text-[#475569]">
              {copy.hubSubtitle}
            </span>
          </span>
        </button>
        <button
          type="button"
          data-testid="hub-install-dismiss-btn"
          aria-label={copy.dismissAria}
          onClick={handleDismiss}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#475569] transition-colors hover:bg-slate-100 hover:text-[#0F172A]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {guideModal}
    </>
  );
}
