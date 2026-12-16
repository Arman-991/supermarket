import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { Language } from '../../types/grocery';
import {
  OWNER_MIN_PASSWORD_LENGTH,
  evaluatePasswordStrength,
  fetchOwnerSecuritySettings,
  saveOwnerGoogleAccounts,
  updateOwnerPasswordSecure,
  type OwnerSecurityActor,
} from '../../utils/ownerSecurity';

export interface AdminSecuritySettingsProps {
  language: Language;
  actor: OwnerSecurityActor;
  signedInViaGoogle: boolean;
  currentGoogleEmail: string | null;
  onOpenResetOrders: () => void;
  onToast: (message: string) => void;
}

const COPY = {
  en: {
    pageTitle: 'Owner Security & Access Control',
    pageSubtitle:
      'Manage your Primary & Backup Google Owner accounts, SHA-256 hashed Owner password, and brute-force protection.',
    googleCardTitle: 'Primary & Backup Google Accounts',
    googleCardDesc:
      'Only these whitelisted Gmail accounts can unlock /admin with Google Sign-In. Add a Backup Gmail so you never lose access if your phone is lost.',
    primaryEmailLabel: 'Primary Owner Gmail',
    primaryEmailPlaceholder: 'owner.primary@gmail.com',
    backupEmailLabel: 'Backup Owner Gmail',
    backupEmailPlaceholder: 'owner.backup@gmail.com',
    useCurrentGoogleBtn: 'Use My Current Google Account',
    noActiveGoogleHint:
      'You signed in with password this session. Type your Gmail below or sign in with Google to auto-fill.',
    saveGoogleBtn: 'Save Google Accounts',
    savingGoogle: 'Saving Google Accounts…',
    googleSavedToast: 'Primary & Backup Google Owner accounts saved securely.',
    passwordCardTitle: 'Change Owner Password',
    passwordCardDesc:
      'Stored as a SHA-256 cryptographic hash protected by a 5-attempt brute-force lockout. Applies immediately to /admin login and Reset Orders.',
    googleSessionSkipNotice:
      'Signed in via Google Auth — Current Password is not required during this session.',
    currentPasswordLabel: 'Current Owner Password',
    currentPasswordPlaceholder: 'Enter current password',
    newPasswordLabel: 'New Owner Password (min 8 characters)',
    newPasswordPlaceholder: 'Enter strong new password',
    confirmPasswordLabel: 'Confirm New Password',
    confirmPasswordPlaceholder: 'Re-enter new password',
    strengthLabel: 'Password strength',
    strengthWeak: 'Weak',
    strengthMedium: 'Medium',
    strengthStrong: 'Strong',
    passwordMismatch: 'New password and confirmation do not match.',
    passwordTooShort: `Password must be at least ${OWNER_MIN_PASSWORD_LENGTH} characters.`,
    updatePasswordBtn: 'Update Owner Password',
    updatingPassword: 'Updating Password…',
    passwordUpdatedToast:
      'Owner password updated (SHA-256) and active lockouts cleared.',
    dangerTitle: 'Test Orders & History Reset',
    dangerDesc:
      'Wipe test orders and reset counters back to #SM-1001 using your Owner password. Products, categories, media, and staff/driver logins are always preserved.',
    resetOrdersBtn: 'Delete Orders / Reset History',
    showPasswordAria: 'Show password',
    hidePasswordAria: 'Hide password',
    loadingSecurity: 'Loading security settings…',
    statusConfigured: 'Whitelisted',
    statusNotSet: 'Not set yet',
  },
  ku: {
    pageTitle: 'ئاسایشی خاوەن کار و پاراستنی چوونەژوورەوە',
    pageSubtitle:
      'بەڕێوەبردنی ئیمەیڵی سەرەکی و یەدەگی گووگڵ، وشەی نهێنی هاشکراوی SHA-256 و پاراستن دژی هەوڵی هەڵە.',
    googleCardTitle: 'هەژمارەکانی گووگڵی سەرەکی و یەدەگ',
    googleCardDesc:
      'تەنها ئەم دوو ئیمەیڵە دەتوانن بە Google Sign-In بچنە ناو /admin. ئیمەیڵێکی یەدەگ دابنێ بۆ ئەوەی هەرگیز دەستڕاگەیشتنت لەدەست نەدەیت.',
    primaryEmailLabel: 'ئیمەیڵی گووگڵی سەرەکی خاوەن کار',
    primaryEmailPlaceholder: 'owner.primary@gmail.com',
    backupEmailLabel: 'ئیمەیڵی گووگڵی یەدەگ (Backup)',
    backupEmailPlaceholder: 'owner.backup@gmail.com',
    useCurrentGoogleBtn: 'بەکارهێنانی هەژماری گووگڵی ئێستام',
    noActiveGoogleHint:
      'ئێستا بە وشەی نهێنی لە ژوورەوەیت. ئیمەیڵەکەت لە خوارەوە بنووسە یان بە گووگڵ بچۆ ژوورەوە بۆ پڕکردنەوەی خۆکار.',
    saveGoogleBtn: 'پاشەکەوتکردنی هەژمارەکانی گووگڵ',
    savingGoogle: 'پاشەکەوتکردن…',
    googleSavedToast:
      'ئیمەیڵی سەرەکی و یەدەگی خاوەن کار بە سەرکەوتوویی پاشەکەوت کران.',
    passwordCardTitle: 'گۆڕینی وشەی نهێنی خاوەن کار',
    passwordCardDesc:
      'بە شێوەی SHA-256 هاش پاشەکەوت دەکرێت و بە قفڵی ٥ هەوڵی هەڵە دەپارێزرێت. دەستبەجێ بۆ /admin و سڕینەوەی داواکارییەکان کاردەکات.',
    googleSessionSkipNotice:
      'بە Google Auth چوویتەتە ژوورەوە — لەم دانیشتنەدا وشەی نهێنی ئێستا پێویست نییە.',
    currentPasswordLabel: 'وشەی نهێنی ئێستای خاوەن کار',
    currentPasswordPlaceholder: 'وشەی نهێنی ئێستا بنووسە',
    newPasswordLabel: 'وشەی نهێنی نوێ (کەمترین ٨ پیت/ژمارە)',
    newPasswordPlaceholder: 'وشەی نهێنی نوێی بەهێز بنووسە',
    confirmPasswordLabel: 'دووبارەکردنەوەی وشەی نهێنی نوێ',
    confirmPasswordPlaceholder: 'وشەی نهێنی نوێ دووبارە بنووسەوە',
    strengthLabel: 'بەهێزی وشەی نهێنی',
    strengthWeak: 'لاواز',
    strengthMedium: 'مامناوەند',
    strengthStrong: 'بەهێز',
    passwordMismatch: 'وشەی نهێنی نوێ و دووبارەکردنەوەکەی هاوتا نین.',
    passwordTooShort: `وشەی نهێنی دەبێت لانیکەم ${OWNER_MIN_PASSWORD_LENGTH} کارەکتەر بێت.`,
    updatePasswordBtn: 'نوێکردنەوەی وشەی نهێنی خاوەن کار',
    updatingPassword: 'نوێکردنەوە…',
    passwordUpdatedToast:
      'وشەی نهێنی خاوەن کار بە SHA-256 نوێکرایەوە و هەموو قفڵەکان لابران.',
    dangerTitle: 'سڕینەوەی داواکارییە تاقیکارییەکان و ڕیسێت',
    dangerDesc:
      'سڕینەوەی داواکارییە تاقیکارییەکان و گەڕاندنەوەی ژمێرەر بۆ #SM-1001 بە وشەی نهێنی خاوەن کار. کاڵاکان، وێنەکان و هەژمارەکانی ستاف/شۆفێر هەمیشە پارێزراون.',
    resetOrdersBtn: 'سڕینەوەی داواکارییەکان / ڕیسێتی تۆمار',
    showPasswordAria: 'پیشاندانی وشەی نهێنی',
    hidePasswordAria: 'شاردنەوەی وشەی نهێنی',
    loadingSecurity: 'بارکردنی ڕێکخستنەکانی ئاسایش…',
    statusConfigured: 'ڕێگەپێدراوە',
    statusNotSet: 'دانەنراوە',
  },
  ar: {
    pageTitle: 'أمان المالك والتحكم بالوصول',
    pageSubtitle:
      'إدارة حسابات جوجل الأساسية والاحتياطية للمالك، وكلمة المرور المشفرة بـ SHA-256، والحماية من المحاولات المتكررة.',
    googleCardTitle: 'حسابات جوجل الأساسية والاحتياطية',
    googleCardDesc:
      'فقط هذه الحسابات المصرح بها يمكنها فتح لوحة /admin عبر جوجل. أضف حساباً احتياطياً حتى لا تفقد الوصول أبداً.',
    primaryEmailLabel: 'بريد جوجل الأساسي للمالك',
    primaryEmailPlaceholder: 'owner.primary@gmail.com',
    backupEmailLabel: 'بريد جوجل الاحتياطي للمالك',
    backupEmailPlaceholder: 'owner.backup@gmail.com',
    useCurrentGoogleBtn: 'استخدام حساب جوجل الحالي',
    noActiveGoogleHint:
      'قمت بتسجيل الدخول بكلمة المرور في هذه الجلسة. اكتب بريدك أدناه أو سجّل الدخول بجوجل للتعبئة التلقائية.',
    saveGoogleBtn: 'حفظ حسابات جوجل',
    savingGoogle: 'جاري الحفظ…',
    googleSavedToast: 'تم حفظ حسابات جوجل الأساسية والاحتياطية بأمان.',
    passwordCardTitle: 'تغيير كلمة مرور المالك',
    passwordCardDesc:
      'تُحفظ بتشفير SHA-256 ومحمية بقفل بعد 5 محاولات خاطئة. تنطبق فوراً على دخول /admin وحذف الطلبات.',
    googleSessionSkipNotice:
      'تم تسجيل الدخول عبر جوجل — كلمة المرور الحالية غير مطلوبة في هذه الجلسة.',
    currentPasswordLabel: 'كلمة مرور المالك الحالية',
    currentPasswordPlaceholder: 'أدخل كلمة المرور الحالية',
    newPasswordLabel: 'كلمة المرور الجديدة (8 أحرف على الأقل)',
    newPasswordPlaceholder: 'أدخل كلمة مرور قوية جديدة',
    confirmPasswordLabel: 'تأكيد كلمة المرور الجديدة',
    confirmPasswordPlaceholder: 'أعد إدخال كلمة المرور الجديدة',
    strengthLabel: 'قوة كلمة المرور',
    strengthWeak: 'ضعيفة',
    strengthMedium: 'متوسطة',
    strengthStrong: 'قوية',
    passwordMismatch: 'كلمة المرور الجديدة وتأكيدها غير متطابقتين.',
    passwordTooShort: `يجب أن تتكون كلمة المرور من ${OWNER_MIN_PASSWORD_LENGTH} أحرف على الأقل.`,
    updatePasswordBtn: 'تحديث كلمة مرور المالك',
    updatingPassword: 'جاري التحديث…',
    passwordUpdatedToast:
      'تم تحديث كلمة مرور المالك (SHA-256) وإلغاء أي حظر مؤقت.',
    dangerTitle: 'حذف الطلبات التجريبية وإعادة ضبط السجل',
    dangerDesc:
      'امسح الطلبات التجريبية وأعد العداد إلى #SM-1001 باستخدام كلمة مرور المالك. المنتجات والأقسام والوسائط وحسابات الفريق محمية دائماً.',
    resetOrdersBtn: 'حذف الطلبات / إعادة ضبط السجل',
    showPasswordAria: 'إظهار كلمة المرور',
    hidePasswordAria: 'إخفاء كلمة المرور',
    loadingSecurity: 'جاري تحميل إعدادات الأمان…',
    statusConfigured: 'مُعتمد',
    statusNotSet: 'غير مضبوط',
  },
} as const;

export function AdminSecuritySettings({
  language,
  actor,
  signedInViaGoogle,
  currentGoogleEmail,
  onOpenResetOrders,
  onToast,
}: AdminSecuritySettingsProps) {
  const copy = COPY[language] ?? COPY.ku;
  const dir = language === 'en' ? 'ltr' : 'rtl';

  const [loading, setLoading] = useState(true);
  const [primaryEmail, setPrimaryEmail] = useState('');
  const [backupEmail, setBackupEmail] = useState('');
  const [savingGoogle, setSavingGoogle] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googleHint, setGoogleHint] = useState<string | null>(null);
  const [googleSaved, setGoogleSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchOwnerSecuritySettings()
      .then((settings) => {
        if (!active) return;
        setPrimaryEmail(settings.primaryGoogleEmail || '');
        setBackupEmail(settings.backupGoogleEmail || '');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const strength = useMemo(
    () => evaluatePasswordStrength(newPassword),
    [newPassword]
  );

  const strengthColor =
    strength.level === 'strong'
      ? 'bg-emerald-600 text-emerald-700'
      : strength.level === 'medium'
        ? 'bg-amber-500 text-amber-700'
        : 'bg-rose-500 text-rose-700';

  const strengthText =
    strength.level === 'strong'
      ? copy.strengthStrong
      : strength.level === 'medium'
        ? copy.strengthMedium
        : copy.strengthWeak;

  function handleUseCurrentGoogleAccount() {
    setGoogleError(null);
    setGoogleSaved(false);
    if (currentGoogleEmail) {
      setPrimaryEmail(currentGoogleEmail);
      setGoogleHint(null);
    } else {
      setGoogleHint(copy.noActiveGoogleHint);
    }
  }

  async function handleSaveGoogle(e: FormEvent) {
    e.preventDefault();
    if (savingGoogle) return;
    setGoogleError(null);
    setGoogleHint(null);
    setGoogleSaved(false);
    setSavingGoogle(true);
    try {
      const saved = await saveOwnerGoogleAccounts({
        primaryGoogleEmail: primaryEmail,
        backupGoogleEmail: backupEmail,
        actor,
      });
      setPrimaryEmail(saved.primaryGoogleEmail);
      setBackupEmail(saved.backupGoogleEmail);
      setGoogleSaved(true);
      onToast(copy.googleSavedToast);
    } catch (err) {
      setGoogleError(
        err instanceof Error ? err.message : 'Failed to save Google accounts.'
      );
    } finally {
      setSavingGoogle(false);
    }
  }

  async function handleUpdatePassword(e: FormEvent) {
    e.preventDefault();
    if (savingPassword) return;
    setPasswordError(null);
    setPasswordSaved(false);

    if (!strength.meetsMinLength) {
      setPasswordError(copy.passwordTooShort);
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setPasswordError(copy.passwordMismatch);
      return;
    }

    setSavingPassword(true);
    try {
      await updateOwnerPasswordSecure({
        currentPassword: signedInViaGoogle ? undefined : currentPassword,
        newPassword,
        signedInViaGoogle,
        actor,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSaved(true);
      onToast(copy.passwordUpdatedToast);
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Failed to update Owner password.'
      );
    } finally {
      setSavingPassword(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E4E7E2] bg-white p-10 text-sm font-bold text-[#617066]">
        <Loader2 className="h-4 w-4 animate-spin text-[#15663C]" />
        <span>{copy.loadingSecurity}</span>
      </div>
    );
  }

  return (
    <div dir={dir} data-testid="admin-security-panel" className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-[#DCE5DE] bg-white p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-black text-[#141A15]">
              {copy.pageTitle}
            </h2>
            <p className="mt-0.5 text-xs font-medium leading-relaxed text-[#617066]">
              {copy.pageSubtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Card 1: Primary & Backup Google Accounts */}
      <section
        data-testid="security-google-card"
        className="rounded-2xl border border-[#DCE5DE] bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Mail className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">
                {copy.googleCardTitle}
              </h3>
              <p className="mt-0.5 text-xs font-medium leading-relaxed text-slate-600">
                {copy.googleCardDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="use-current-google-btn"
            onClick={handleUseCurrentGoogleAccount}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
          >
            <UserCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            <span>{copy.useCurrentGoogleBtn}</span>
          </button>
        </div>

        <form onSubmit={handleSaveGoogle} className="mt-5 space-y-4">
          {googleHint && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-semibold text-blue-800">
              {googleHint}
            </div>
          )}

          {googleError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{googleError}</span>
            </div>
          )}

          {googleSaved && (
            <div
              data-testid="security-google-saved-banner"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{copy.googleSavedToast}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="security-primary-email"
                  className="text-xs font-extrabold text-slate-700"
                >
                  {copy.primaryEmailLabel}
                </label>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                    primaryEmail.trim()
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {primaryEmail.trim()
                    ? copy.statusConfigured
                    : copy.statusNotSet}
                </span>
              </div>
              <input
                id="security-primary-email"
                data-testid="security-primary-email-input"
                type="email"
                dir="ltr"
                value={primaryEmail}
                onChange={(e) => {
                  setPrimaryEmail(e.target.value);
                  setGoogleSaved(false);
                }}
                placeholder={copy.primaryEmailPlaceholder}
                className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="security-backup-email"
                  className="text-xs font-extrabold text-slate-700"
                >
                  {copy.backupEmailLabel}
                </label>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                    backupEmail.trim()
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {backupEmail.trim()
                    ? copy.statusConfigured
                    : copy.statusNotSet}
                </span>
              </div>
              <input
                id="security-backup-email"
                data-testid="security-backup-email-input"
                type="email"
                dir="ltr"
                value={backupEmail}
                onChange={(e) => {
                  setBackupEmail(e.target.value);
                  setGoogleSaved(false);
                }}
                placeholder={copy.backupEmailPlaceholder}
                className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              data-testid="security-save-google-btn"
              disabled={savingGoogle}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#15663C] px-5 text-sm font-black text-white shadow-xs transition hover:bg-[#104F2E] disabled:opacity-60"
            >
              {savingGoogle ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{copy.savingGoogle}</span>
                </>
              ) : (
                <span>{copy.saveGoogleBtn}</span>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Card 2: Change Owner Password (SHA-256) */}
      <section
        data-testid="security-password-card"
        className="rounded-2xl border border-[#DCE5DE] bg-white p-5 shadow-xs"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900">
              {copy.passwordCardTitle}
            </h3>
            <p className="mt-0.5 text-xs font-medium leading-relaxed text-slate-600">
              {copy.passwordCardDesc}
            </p>
          </div>
        </div>

        <form onSubmit={handleUpdatePassword} className="mt-5 space-y-4">
          {signedInViaGoogle && (
            <div
              data-testid="google-session-password-bypass-notice"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{copy.googleSessionSkipNotice}</span>
            </div>
          )}

          {passwordError && (
            <div
              role="alert"
              data-testid="security-password-error"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{passwordError}</span>
            </div>
          )}

          {passwordSaved && (
            <div
              data-testid="security-password-saved-banner"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{copy.passwordUpdatedToast}</span>
            </div>
          )}

          {!signedInViaGoogle && (
            <div>
              <label
                htmlFor="security-current-password"
                className="mb-1.5 block text-xs font-extrabold text-slate-700"
              >
                {copy.currentPasswordLabel}
              </label>
              <div className="relative" dir="ltr">
                <input
                  id="security-current-password"
                  data-testid="security-current-password-input"
                  type={showCurrentPw ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    setPasswordError(null);
                  }}
                  placeholder={copy.currentPasswordPlaceholder}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 ps-3.5 pe-11 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((p) => !p)}
                  aria-label={
                    showCurrentPw
                      ? copy.hidePasswordAria
                      : copy.showPasswordAria
                  }
                  className="absolute inset-y-0 end-2 flex items-center px-2 text-slate-500 hover:text-slate-800"
                >
                  {showCurrentPw ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="security-new-password"
                className="mb-1.5 block text-xs font-extrabold text-slate-700"
              >
                {copy.newPasswordLabel}
              </label>
              <div className="relative" dir="ltr">
                <input
                  id="security-new-password"
                  data-testid="security-new-password-input"
                  type={showNewPw ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setPasswordError(null);
                    setPasswordSaved(false);
                  }}
                  placeholder={copy.newPasswordPlaceholder}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 ps-3.5 pe-11 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((p) => !p)}
                  aria-label={
                    showNewPw ? copy.hidePasswordAria : copy.showPasswordAria
                  }
                  className="absolute inset-y-0 end-2 flex items-center px-2 text-slate-500 hover:text-slate-800"
                >
                  {showNewPw ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* Live Strength Meter */}
              {newPassword.length > 0 && (
                <div
                  data-testid="password-strength-indicator"
                  className="mt-2 space-y-1"
                >
                  <div className="flex gap-1.5">
                    <span
                      className={`h-1.5 flex-1 rounded-full ${
                        strength.level === 'strong'
                          ? 'bg-emerald-600'
                          : strength.level === 'medium'
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                      }`}
                    />
                    <span
                      className={`h-1.5 flex-1 rounded-full ${
                        strength.level === 'strong'
                          ? 'bg-emerald-600'
                          : strength.level === 'medium'
                            ? 'bg-amber-500'
                            : 'bg-slate-200'
                      }`}
                    />
                    <span
                      className={`h-1.5 flex-1 rounded-full ${
                        strength.level === 'strong'
                          ? 'bg-emerald-600'
                          : 'bg-slate-200'
                      }`}
                    />
                  </div>
                  <p className={`text-[11px] font-bold ${strengthColor.split(' ')[1]}`}>
                    {copy.strengthLabel}: {strengthText}
                  </p>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="security-confirm-password"
                className="mb-1.5 block text-xs font-extrabold text-slate-700"
              >
                {copy.confirmPasswordLabel}
              </label>
              <div className="relative" dir="ltr">
                <input
                  id="security-confirm-password"
                  data-testid="security-confirm-password-input"
                  type={showConfirmPw ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setPasswordError(null);
                  }}
                  placeholder={copy.confirmPasswordPlaceholder}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 ps-3.5 pe-11 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPw((p) => !p)}
                  aria-label={
                    showConfirmPw
                      ? copy.hidePasswordAria
                      : copy.showPasswordAria
                  }
                  className="absolute inset-y-0 end-2 flex items-center px-2 text-slate-500 hover:text-slate-800"
                >
                  {showConfirmPw ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              data-testid="security-update-password-btn"
              disabled={savingPassword}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-black text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-60"
            >
              {savingPassword ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{copy.updatingPassword}</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>{copy.updatePasswordBtn}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Card 3: Danger Zone — Reset Orders */}
      <section className="rounded-2xl border border-rose-200 bg-rose-50/40 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <h3 className="text-sm font-black text-rose-900">
              {copy.dangerTitle}
            </h3>
            <p className="mt-1 text-xs font-medium leading-relaxed text-rose-800/90">
              {copy.dangerDesc}
            </p>
          </div>
          <button
            type="button"
            data-testid="security-reset-orders-btn"
            onClick={onOpenResetOrders}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-black text-white shadow-xs transition hover:bg-rose-700 active:scale-[0.98]"
          >
            <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.resetOrdersBtn}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
