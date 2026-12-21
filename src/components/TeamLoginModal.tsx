import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { useLanguage } from '../hooks/useLanguage';
import { loginOwnerWithGoogle } from '../utils/ownerSecurity';
import { navigateAppRoute } from '../utils/secretAdminUnlock';
import { loginUnifiedUser } from '../utils/unifiedAuth';

export interface TeamLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MODAL_COPY = {
  ku: {
    title: 'چوونەژوورەوەی ستاف و خاوەن کار',
    subtitle: 'خاوەن کار، کارمەندی کۆگا، یان شۆفێر — بە شێوەی خۆکار دەگوازرێیتەوە بۆ بەشەکەت',
    googleOwnerBtn: 'بەردەوامبە بە گووگڵ (خاوەن کار / یەدەگ)',
    googleOwnerHelper: 'ئیمەیڵی سەرەکی یان یەدەگی خاوەن کار بەکاربهێنە',
    googleSigningIn: 'پشکنینی هەژماری گووگڵ…',
    dividerOr: 'یان بە ناوی بەکارهێنەر و وشەی نهێنی بچۆ ژوورەوە',
    usernameLabel: 'ناو یان ناوی بەکارهێنەر',
    usernamePlaceholder: 'owner · staff1 · driver1 یان ژمارەی مۆبایل',
    passwordLabel: 'وشەی نهێنی یان PIN',
    passwordPlaceholder: 'وشەی نهێنی یان کۆدی ٤ ژمارەیی',
    loginBtn: 'چوونەژوورەوە',
    loggingIn: 'پشکنینی زانیارییەکان…',
    closeAria: 'داخستن',
    showPasswordAria: 'پیشاندانی وشەی نهێنی',
    hidePasswordAria: 'شاردنەوەی وشەی نهێنی',
    missingFields: 'تکایە ناو یان ناوی بەکارهێنەر و وشەی نهێنی/PIN بنووسە.',
    invalidCreds: 'ناوی بەکارهێنەر یان وشەی نهێنی/PIN هەڵەیە. تکایە دووبارە هەوڵبدەرەوە.',
    networkError: 'هەڵەی پەیوەندی ڕوویدا. تکایە دووبارە هەوڵبدەرەوە.',
    securityHint: 'چوونەژوورەوەی پارێزراو — پشکنین لەسەر سێرڤەر',
  },
  ar: {
    title: 'تسجيل دخول الفريق والمالك',
    subtitle: 'المالك، موظف المخزن، أو السائق — سيتم توجيهك تلقائياً لمساحة عملك',
    googleOwnerBtn: 'المتابعة بحساب جوجل (المالك / الاحتياطي)',
    googleOwnerHelper: 'استخدم بريد المالك الأساسي أو الاحتياطي',
    googleSigningIn: 'جاري التحقق من حساب جوجل…',
    dividerOr: 'أو سجّل الدخول باسم المستخدم وكلمة المرور',
    usernameLabel: 'الاسم أو اسم المستخدم',
    usernamePlaceholder: 'owner · staff1 · driver1 أو رقم الهاتف',
    passwordLabel: 'كلمة المرور أو الرمز',
    passwordPlaceholder: 'كلمة المرور أو رمز PIN من 4 أرقام',
    loginBtn: 'تسجيل الدخول',
    loggingIn: 'جاري التحقق من البيانات…',
    closeAria: 'إغلاق',
    showPasswordAria: 'إظهار كلمة المرور',
    hidePasswordAria: 'إخفاء كلمة المرور',
    missingFields: 'يرجى إدخال الاسم أو اسم المستخدم وكلمة المرور أو الرمز.',
    invalidCreds: 'بيانات الدخول غير صحيحة. يرجى التحقق والمحاولة مرة أخرى.',
    networkError: 'تعذر الاتصال. يرجى المحاولة مرة أخرى.',
    securityHint: 'دخول محمي — يتم التحقق عبر الخادم',
  },
  en: {
    title: 'Team & Owner Login',
    subtitle: 'Owner, Warehouse Staff, or Driver — automatically opens your workspace',
    googleOwnerBtn: 'Continue with Google (Owner / Backup)',
    googleOwnerHelper: 'Use your Primary or Backup Owner Gmail',
    googleSigningIn: 'Verifying Google account…',
    dividerOr: 'or sign in with username & password',
    usernameLabel: 'Name or Username',
    usernamePlaceholder: 'owner · staff1 · driver1 or phone',
    passwordLabel: 'Password or PIN',
    passwordPlaceholder: 'Password or 4-digit PIN',
    loginBtn: 'Log In',
    loggingIn: 'Verifying credentials…',
    closeAria: 'Close',
    showPasswordAria: 'Show password',
    hidePasswordAria: 'Hide password',
    missingFields: 'Please enter both your Name/Username and Password/PIN.',
    invalidCreds: 'Invalid credentials. Please check your username and password/PIN.',
    networkError: 'Connection issue. Please try again.',
    securityHint: 'Protected workspace access — verified server-side',
  },
} as const;

function GoogleGIcon() {
  return (
    <svg
      className="h-5 w-5 shrink-0"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.51 5.51 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3c-1.07.72-2.45 1.14-4.08 1.14-3.14 0-5.8-2.12-6.75-4.97H1.25v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.25 14.26a7.21 7.21 0 0 1 0-4.52v-3.1H1.25a12 12 0 0 0 0 10.72l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.25 6.64l4 3.1c.95-2.85 3.61-4.97 6.75-4.97z"
      />
    </svg>
  );
}

export function TeamLoginModal({ isOpen, onClose }: TeamLoginModalProps) {
  const { language } = useLanguage();
  const copy = MODAL_COPY[language] ?? MODAL_COPY.ku;
  const dir = language === 'en' ? 'ltr' : 'rtl';

  const [nameOrUsername, setNameOrUsername] = useState('');
  const [passwordOrPin, setPasswordOrPin] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const usernameInputRef = useRef<HTMLInputElement | null>(null);
  const busy = submitting || googleSubmitting;

  // Reset form and focus username whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setPasswordOrPin('');
    setShowPassword(false);
    const focusTimer = window.setTimeout(() => {
      usernameInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(focusTimer);
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, busy]);

  if (!isOpen) return null;

  async function handleGoogleOwnerLogin() {
    if (busy) return;
    setErrorMessage(null);
    setGoogleSubmitting(true);
    try {
      const result = await loginOwnerWithGoogle();
      if (result.redirecting) {
        return;
      }
      if (!result.ok) {
        if (!result.cancelled) {
          setErrorMessage(result.error || copy.invalidCreds);
        }
        return;
      }
      setNameOrUsername('');
      setPasswordOrPin('');
      onClose();
      navigateAppRoute('/admin');
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message ? err.message : copy.networkError
      );
    } finally {
      setGoogleSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setErrorMessage(null);

    const trimmedUser = nameOrUsername.trim();
    const trimmedPass = passwordOrPin.trim();
    if (!trimmedUser || !trimmedPass) {
      setErrorMessage(copy.missingFields);
      return;
    }

    setSubmitting(true);
    try {
      const result = await loginUnifiedUser(trimmedUser, trimmedPass);
      if (!result.ok) {
        if (result.errorCode === 'locked_out' && result.errorMessage) {
          setErrorMessage(result.errorMessage);
        } else if (result.errorCode === 'missing_fields') {
          setErrorMessage(copy.missingFields);
        } else if (result.errorCode === 'network_error') {
          setErrorMessage(copy.networkError);
        } else {
          setErrorMessage(copy.invalidCreds);
        }
        return;
      }

      setNameOrUsername('');
      setPasswordOrPin('');
      onClose();
      navigateAppRoute(result.redirectPath);
    } catch {
      setErrorMessage(copy.networkError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-login-modal-title"
      dir={dir}
      data-testid="team-login-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-emerald-100 bg-white shadow-2xl">
        {/* Top Branded Header */}
        <div className="relative bg-gradient-to-br from-[#065F46] via-[#059669] to-[#047857] px-5 pt-5 pb-6 text-white">
          <button
            type="button"
            data-testid="team-login-close-btn"
            aria-label={copy.closeAria}
            disabled={busy}
            onClick={onClose}
            className="absolute end-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 active:scale-95 disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-2.5 pe-10">
            <img
              src="/logo-icon.png"
              alt={APP_CONFIG.brandName}
              className="h-11 w-11 shrink-0 rounded-2xl bg-white p-1 shadow-sm"
            />
            <img
              src="/logo-text.png"
              alt={APP_CONFIG.brandName}
              className="h-8 w-auto max-w-[160px] rounded-lg bg-white/95 px-2 py-1 object-contain shadow-xs"
            />
          </div>

          <h2
            id="team-login-modal-title"
            className="mt-4 font-display text-xl font-black tracking-tight text-white"
          >
            {copy.title}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-emerald-50/95">
            {copy.subtitle}
          </p>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {errorMessage && (
            <div
              role="alert"
              data-testid="team-login-error"
              className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-bold text-rose-800"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Primary / Backup Owner Google Auth Button */}
          <div className="space-y-1.5">
            <button
              type="button"
              data-testid="team-login-google-btn"
              disabled={busy}
              onClick={handleGoogleOwnerLogin}
              className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {googleSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-slate-600" aria-hidden="true" />
                  <span>{copy.googleSigningIn}</span>
                </>
              ) : (
                <>
                  <GoogleGIcon />
                  <span>{copy.googleOwnerBtn}</span>
                </>
              )}
            </button>
            <p className="text-center text-[11px] font-medium text-slate-500">
              {copy.googleOwnerHelper}
            </p>
          </div>

          {/* Subtle Divider */}
          <div className="relative flex items-center py-0.5">
            <div className="grow border-t border-slate-200" />
            <span className="mx-3 shrink text-[11px] font-bold text-slate-400">
              {copy.dividerOr}
            </span>
            <div className="grow border-t border-slate-200" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
          {/* Input 1: Name or Username */}
          <div>
            <label
              htmlFor="team-login-username"
              className="mb-1.5 block text-xs font-extrabold text-slate-700"
            >
              {copy.usernameLabel}
            </label>
            <div className="relative">
              <User
                className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={usernameInputRef}
                id="team-login-username"
                data-testid="team-login-username-input"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoFocus
                disabled={busy}
                value={nameOrUsername}
                onChange={(e) => {
                  setNameOrUsername(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder={copy.usernamePlaceholder}
                className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50/70 ps-10 pe-4 text-sm font-semibold text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
              />
            </div>
          </div>

          {/* Input 2: Password or PIN */}
          <div>
            <label
              htmlFor="team-login-password"
              className="mb-1.5 block text-xs font-extrabold text-slate-700"
            >
              {copy.passwordLabel}
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="team-login-password"
                data-testid="team-login-password-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                disabled={busy}
                value={passwordOrPin}
                onChange={(e) => {
                  setPasswordOrPin(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder={copy.passwordPlaceholder}
                className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50/70 ps-10 pe-12 text-sm font-semibold text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
              />
              <button
                type="button"
                data-testid="team-login-toggle-password"
                aria-label={
                  showPassword ? copy.hidePasswordAria : copy.showPasswordAria
                }
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute end-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Primary Submit Button */}
          <button
            type="submit"
            data-testid="team-login-submit-btn"
            disabled={busy}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 text-sm font-black text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{copy.loggingIn}</span>
              </>
            ) : (
              <span>{copy.loginBtn}</span>
            )}
          </button>

          <p className="flex items-center justify-center gap-1.5 pt-1 text-center text-[11px] font-semibold text-slate-500">
            <ShieldCheck
              className="h-3.5 w-3.5 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>{copy.securityHint}</span>
          </p>

          <div className="border-t border-slate-100 pt-2 text-center">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onClose();
                navigateAppRoute('/investor');
              }}
              className="text-xs font-bold text-[#2E6F40] hover:underline"
            >
              {language === 'ku'
                ? 'پۆرتاڵی وەبەرهێنەر و بازرگانانی FBA ←'
                : language === 'ar'
                  ? 'بوابة المستثمرين وتجار FBA ←'
                  : 'Investor & FBA Merchant Portal →'}
            </button>
          </div>
        </form>
        </div>
      </div>
    </div>
  );
}
