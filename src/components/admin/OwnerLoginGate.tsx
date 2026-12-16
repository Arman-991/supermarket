import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import type { Language } from '../../types/grocery';
import {
  DEFAULT_OWNER_USERNAME,
  OWNER_SESSION_TTL_MS,
  normalizePortalUsername,
  type OwnerPortalSession,
} from '../../utils/ownerAuthLogic';
import {
  loginOwnerWithGoogle,
  verifyOwnerPassword,
} from '../../utils/ownerSecurity';

interface OwnerLoginGateProps {
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  onOwnerPasswordUnlocked: (session: OwnerPortalSession) => void;
  onFirebaseEmailLogin: (email: string, password: string) => Promise<void>;
  onFirebaseGoogleLogin?: () => Promise<void>;
  firebaseError?: string | null;
  onBackToStore: () => void;
}

const GATE_COPY: Record<
  Language,
  {
    badge: string;
    title: string;
    subtitle: string;
    googleOwnerBtn: string;
    googleOwnerHelper: string;
    googleSigningIn: string;
    dividerOr: string;
    usernameLabel: string;
    usernamePlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    unlockBtn: string;
    unlocking: string;
    wrongCreds: string;
    staffBlocked: string;
    firebaseToggle: string;
    emailLabel: string;
    signInEmail: string;
    backToStore: string;
    portalHint: string;
  }
> = {
  en: {
    badge: 'Owner-Only Protected Area',
    title: `${APP_CONFIG.brandName} Owner Lock`,
    subtitle:
      'Restricted exclusively to the store owner. Sign in with your Primary/Backup Gmail or Owner password.',
    googleOwnerBtn: 'Continue with Google (Owner / Backup)',
    googleOwnerHelper: 'Use your Primary or Backup Owner Gmail',
    googleSigningIn: 'Verifying Google Owner account…',
    dividerOr: 'or sign in with username & password',
    usernameLabel: 'Owner Username',
    usernamePlaceholder: 'owner',
    passwordLabel: 'Owner Password',
    passwordPlaceholder: 'Enter owner password',
    unlockBtn: 'Unlock Admin Panel',
    unlocking: 'Verifying Owner Access…',
    wrongCreds: 'Invalid owner username or password. Access denied.',
    staffBlocked:
      'Staff and driver accounts cannot unlock /admin. Please sign in at /warehouse or /driver.',
    firebaseToggle: 'Or sign in with Firebase Email & Password',
    emailLabel: 'Owner Firebase Email',
    signInEmail: 'Sign in with Email',
    backToStore: 'Back to Storefront',
    portalHint: 'Staff → /warehouse · Drivers → /driver',
  },
  ku: {
    badge: 'بەشی پارێزراوی تەنها بۆ خاوەن',
    title: `قفڵی خاوەنی ${APP_CONFIG.brandName}`,
    subtitle:
      'ئەم بەشە تەنها بۆ خاوەنی فرۆشگایە. بە ئیمەیڵی گووگڵ (سەرەکی یان یەدەگ) یان وشەی نهێنی خاوەن بچۆ ژوورەوە.',
    googleOwnerBtn: 'بەردەوامبە بە گووگڵ (خاوەن کار / یەدەگ)',
    googleOwnerHelper: 'ئیمەیڵی سەرەکی یان یەدەگی خاوەن کار بەکاربهێنە',
    googleSigningIn: 'پشکنینی هەژماری گووگڵی خاوەن…',
    dividerOr: 'یان بە ناوی بەکارهێنەر و وشەی نهێنی بچۆ ژوورەوە',
    usernameLabel: 'ناوی بەکارهێنەری خاوەن',
    usernamePlaceholder: 'owner',
    passwordLabel: 'وشەی نهێنی خاوەن',
    passwordPlaceholder: 'وشەی نهێنی خاوەن بنووسە',
    unlockBtn: 'کردنەوەی پانێڵی بەڕێوەبردن',
    unlocking: 'پشکنینی مۆڵەتی خاوەن…',
    wrongCreds:
      'ناوی بەکارهێنەر یان وشەی نهێنی خاوەن هەڵەیە. ڕێگەپێدان ڕەتکرایەوە.',
    staffBlocked:
      'هەژماری کارمەندی کۆگا و شۆفێر ناتوانێت /admin بکاتەوە. تکایە لە /warehouse یان /driver بچۆ ژوورەوە.',
    firebaseToggle: 'یان چوونەژوورەوە بە ئیمەیڵ و وشەی نهێنی Firebase',
    emailLabel: 'ئیمەیڵی خاوەن لە Firebase',
    signInEmail: 'چوونەژوورەوە بە ئیمەیڵ',
    backToStore: 'گەڕانەوە بۆ فرۆشگا',
    portalHint: 'کۆگا ← /warehouse · شۆفێر ← /driver',
  },
  ar: {
    badge: 'منطقة محمية للمالك فقط',
    title: `قفل مالك ${APP_CONFIG.brandName}`,
    subtitle:
      'مخصص حصرياً لمالك المتجر. سجّل الدخول بحساب جوجل الأساسي/الاحتياطي أو بكلمة مرور المالك.',
    googleOwnerBtn: 'المتابعة بحساب جوجل (المالك / الاحتياطي)',
    googleOwnerHelper: 'استخدم بريد المالك الأساسي أو الاحتياطي',
    googleSigningIn: 'جاري التحقق من حساب جوجل للمالك…',
    dividerOr: 'أو سجّل الدخول باسم المستخدم وكلمة المرور',
    usernameLabel: 'اسم مستخدم المالك',
    usernamePlaceholder: 'owner',
    passwordLabel: 'كلمة مرور المالك',
    passwordPlaceholder: 'أدخل كلمة مرور المالك',
    unlockBtn: 'فتح لوحة الإدارة',
    unlocking: 'جاري التحقق من صلاحية المالك…',
    wrongCreds:
      'اسم المستخدم أو كلمة مرور المالك غير صحيحة. تم رفض الدخول.',
    staffBlocked:
      'حسابات موظفي المخزن والسائقين لا تملك صلاحية فتح /admin. يرجى الدخول عبر /warehouse أو /driver.',
    firebaseToggle: 'أو الدخول عبر البريد الإلكتروني وكلمة مرور Firebase',
    emailLabel: 'بريد المالك في Firebase',
    signInEmail: 'الدخول بالبريد الإلكتروني',
    backToStore: 'العودة إلى المتجر',
    portalHint: 'المخزن ← /warehouse · السائقون ← /driver',
  },
};

function GoogleGIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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

export function OwnerLoginGate({
  language,
  onChangeLanguage,
  onOwnerPasswordUnlocked,
  onFirebaseEmailLogin,
  firebaseError,
  onBackToStore,
}: OwnerLoginGateProps) {
  const copy = GATE_COPY[language];
  const isRtl = language === 'ku' || language === 'ar';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showFirebaseAuth, setShowFirebaseAuth] = useState(false);
  const [email, setEmail] = useState('');
  const [fbPassword, setFbPassword] = useState('');

  const busy = submitting || googleSubmitting;

  async function handleGoogleOwnerSignIn() {
    if (busy) return;
    setErrorMsg(null);
    setGoogleSubmitting(true);
    try {
      const result = await loginOwnerWithGoogle();
      if (result.redirecting) {
        return;
      }
      if (!result.ok || !result.uid) {
        if (!result.cancelled) {
          setErrorMsg(result.error || copy.wrongCreds);
        }
        return;
      }

      const now = Date.now();
      onOwnerPasswordUnlocked({
        uid: result.uid,
        username: result.username || DEFAULT_OWNER_USERNAME,
        email: result.email,
        role: 'owner',
        authMethod: 'google',
        authenticatedAtMs: now,
        expiresAtMs: now + OWNER_SESSION_TTL_MS,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message ? err.message : copy.wrongCreds
      );
    } finally {
      setGoogleSubmitting(false);
    }
  }

  async function handleOwnerUnlock(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setErrorMsg(null);
    const cleanUser = normalizePortalUsername(username);
    const cleanPass = password.trim();

    if (!cleanUser || !cleanPass) {
      setErrorMsg(copy.wrongCreds);
      return;
    }

    // Explicitly detect common staff/driver usernames and show clear separation guidance
    if (
      cleanUser.startsWith('staff') ||
      cleanUser.startsWith('picker') ||
      cleanUser.startsWith('driver')
    ) {
      setErrorMsg(copy.staffBlocked);
      return;
    }

    setSubmitting(true);
    try {
      const result = await verifyOwnerPassword(cleanPass, cleanUser);
      if (!result.ok || !result.uid || !result.username) {
        if (result.lockedOut && result.error) {
          setErrorMsg(result.error);
        } else {
          setErrorMsg(copy.wrongCreds);
        }
        return;
      }

      const now = Date.now();
      onOwnerPasswordUnlocked({
        uid: result.uid,
        username: result.username,
        role: 'owner',
        authMethod: 'password',
        authenticatedAtMs: now,
        expiresAtMs: now + OWNER_SESSION_TTL_MS,
      });
    } catch {
      setErrorMsg(copy.wrongCreds);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFirebaseEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onFirebaseEmailLogin(email.trim(), fbPassword);
    } catch {
      setErrorMsg(copy.wrongCreds);
    } finally {
      setSubmitting(false);
    }
  }

  const displayError = errorMsg || firebaseError;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="owner-login-gate"
      className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6F4] px-4 py-8 text-[#141A15]"
    >
      <div className="w-full max-w-md rounded-3xl border border-[#DCE5DE] bg-white p-6 shadow-xl sm:p-8">
        {/* Top Brand + Language Bar */}
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800 ring-1 ring-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.badge}</span>
          </span>
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs font-bold">
            {(['ku', 'ar', 'en'] as Language[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onChangeLanguage(code)}
                className={`rounded-lg px-2 py-1 transition-colors ${
                  language === code
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {code === 'ku' ? 'کوردی' : code === 'ar' ? 'العربية' : 'EN'}
              </button>
            ))}
          </div>
        </div>

        {/* Lock Header */}
        <div className="mt-5 flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-md">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-xl font-black tracking-tight text-slate-900">
              {copy.title}
            </h1>
            <p className="mt-0.5 text-xs font-medium leading-relaxed text-slate-600">
              {copy.subtitle}
            </p>
          </div>
        </div>

        {/* Error Alert */}
        {displayError && (
          <div
            role="alert"
            data-testid="owner-login-error"
            className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-bold text-rose-800"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <span>{displayError}</span>
          </div>
        )}

        {/* Primary & Backup Google Auth Button */}
        <div className="mt-5 space-y-1.5">
          <button
            type="button"
            data-testid="owner-google-login-btn"
            disabled={busy}
            onClick={handleGoogleOwnerSignIn}
            className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {googleSubmitting ? (
              <>
                <Loader2
                  className="h-4 w-4 animate-spin text-slate-600"
                  aria-hidden="true"
                />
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

        {/* Divider */}
        <div className="relative my-5 flex items-center">
          <div className="grow border-t border-slate-200" />
          <span className="mx-3 shrink text-[11px] font-bold text-slate-400">
            {copy.dividerOr}
          </span>
          <div className="grow border-t border-slate-200" />
        </div>

        {/* Primary Owner Username + Password Form */}
        <form onSubmit={handleOwnerUnlock} className="space-y-4">
          <div>
            <label
              htmlFor="owner-username"
              className="block text-xs font-extrabold uppercase tracking-wider text-slate-600"
            >
              {copy.usernameLabel}
            </label>
            <input
              id="owner-username"
              data-testid="owner-username-input"
              type="text"
              autoComplete="username"
              dir="ltr"
              required
              disabled={busy}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={copy.usernamePlaceholder}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="owner-password"
              className="block text-xs font-extrabold uppercase tracking-wider text-slate-600"
            >
              {copy.passwordLabel}
            </label>
            <div className="relative mt-1.5" dir="ltr">
              <input
                id="owner-password"
                data-testid="owner-password-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                dir="ltr"
                required
                disabled={busy}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={copy.passwordPlaceholder}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 pe-11 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 end-2 flex items-center px-2 text-slate-500 hover:text-slate-800"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            data-testid="owner-unlock-submit"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-black text-white shadow-md transition-all hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{copy.unlocking}</span>
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>{copy.unlockBtn}</span>
              </>
            )}
          </button>
        </form>

        {/* Secondary Firebase Email/Password Owner Option */}
        <div className="mt-5 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => setShowFirebaseAuth((prev) => !prev)}
            className="w-full text-center text-xs font-bold text-emerald-700 hover:text-emerald-900"
          >
            {copy.firebaseToggle}
          </button>

          {showFirebaseAuth && (
            <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <form onSubmit={handleFirebaseEmailSubmit} className="space-y-2.5">
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={copy.emailLabel}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                />
                <input
                  type="password"
                  dir="ltr"
                  required
                  value={fbPassword}
                  onChange={(e) => setFbPassword(e.target.value)}
                  placeholder={copy.passwordLabel}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {copy.signInEmail}
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Footer Links */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1 font-bold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.backToStore}</span>
          </button>
          <span className="font-semibold text-slate-400" dir="ltr">
            {copy.portalHint}
          </span>
        </div>
      </div>
    </div>
  );
}
