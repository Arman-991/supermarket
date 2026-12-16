import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { auth, db } from '../lib/firebase';
import type { Language } from '../types/grocery';
import { normalizeDigits } from '../utils/supermarketLogic';
import {
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SEC,
  buildWhatsAppOtpFallbackLink,
  generateFourDigitOtp,
} from '../utils/whatsappOtpLogic';

export interface WhatsAppOtpModalProps {
  open: boolean;
  language: Language;
  uid: string | null;
  phoneE164: string;
  formattedPhone: string;
  onClose: () => void;
  onVerified: (result: { phoneE164: string; verifiedAtMs: number }) => Promise<void>;
}

interface StoredOtpRecord {
  code: string;
  phone: string;
  expiresAt: number;
  attempts: number;
}

const SESSION_OTP_KEY = 'suppermart_pending_otp';

function writeSessionOtp(record: StoredOtpRecord): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(SESSION_OTP_KEY, JSON.stringify(record));
    }
  } catch {
    // ignore storage errors
  }
}

function readSessionOtp(phoneE164: string): StoredOtpRecord | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(SESSION_OTP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredOtpRecord>;
    if (
      parsed &&
      parsed.phone === phoneE164 &&
      typeof parsed.code === 'string' &&
      typeof parsed.expiresAt === 'number'
    ) {
      return {
        code: parsed.code,
        phone: parsed.phone,
        expiresAt: parsed.expiresAt,
        attempts: typeof parsed.attempts === 'number' ? parsed.attempts : 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function clearSessionOtp(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(SESSION_OTP_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

const COPY = {
  ku: {
    title: 'پشتڕاستکردنەوەی ژمارەی واتسئاپ',
    subtitle: 'کۆدێکی ٤ ژمارەیی بۆ بەستنەوەی ژمارەی واتسئاپەکەت بە هەژماری Suppermart بنووسە.',
    sending: 'ناردنی کۆدی پشتڕاستکردنەوە...',
    sentViaApiBadge: 'کۆدەکە لە ڕێگەی واتسئاپەوە نێردرا',
    fallbackBody:
      'ناردنی خۆکار لەم دۆخەدا چالاک نییە — ئەم کۆدە ٤ ژمارەییە بنووسە بۆ پشتڕاستکردنەوە و پاشەکەوتکردن:',
    codeLabel: 'کۆد (Code):',
    connectViaWhatsapp: 'بەستنەوە لە ڕێگەی واتسئاپ',
    enterCodeLabel: 'کۆدی ٤ ژمارەیی بنووسە',
    verifyAndSave: 'پشتڕاستکردنەوە و پاشەکەوتکردن',
    verifying: 'پشکنینی کۆد و پاشەکەوتکردن...',
    resendCode: 'دووبارە ناردنی کۆد',
    resendIn: 'دووبارە ناردن دوای',
    secondsSuffix: 'چرکە',
    closeLabel: 'داخستن',
    errIncomplete: 'تکایە هەر ٤ ژمارەکە بنووسە.',
    errExpired: 'کاتی ئەم کۆدە تەواو بووە. تکایە دووبارە کۆدێکی نوێ بنێرە.',
    errTooMany: 'هەوڵی هەڵە زۆر بوو. تکایە کۆدێکی نوێ بنێرە.',
    errWrongPrefix: 'کۆدەکە هەڵەیە. هەوڵی ماوە:',
    errSaveFailed: 'کۆدەکە ڕاست بوو بەڵام پاشەکەوتکردن سەرکەوتوو نەبوو. دووبارە هەوڵبدە.',
  },
  ar: {
    title: 'توثيق رقم الواتساب',
    subtitle: 'أدخل رمز التحقق المكون من ٤ أرقام لربط رقم واتساب بحسابك في Suppermart.',
    sending: 'جاري إرسال رمز التحقق...',
    sentViaApiBadge: 'تم إرسال الرمز عبر واتساب',
    fallbackBody:
      'الإرسال التلقائي غير مفعل في هذا الوضع — أدخل رمز التحقق هذا لإكمال التوثيق والحفظ:',
    codeLabel: 'الرمز (Code):',
    connectViaWhatsapp: 'الربط عبر واتساب',
    enterCodeLabel: 'أدخل الرمز المكون من ٤ أرقام',
    verifyAndSave: 'تأكيد وحفظ الملف الشخصي',
    verifying: 'جاري التحقق والحفظ...',
    resendCode: 'إعادة إرسال الرمز',
    resendIn: 'إعادة الإرسال خلال',
    secondsSuffix: 'ثانية',
    closeLabel: 'إغلاق',
    errIncomplete: 'يرجى إدخال الأرقام الأربعة كاملة.',
    errExpired: 'انتهت صلاحية الرمز. يرجى طلب رمز جديد.',
    errTooMany: 'محاولات خاطئة كثيرة. يرجى طلب رمز جديد.',
    errWrongPrefix: 'الرمز غير صحيح. المحاولات المتبقية:',
    errSaveFailed: 'تم التحقق ولكن تعذر حفظ الملف الآن. حاول مرة أخرى.',
  },
  en: {
    title: 'Verify Your WhatsApp Number',
    subtitle: 'Enter the 4-digit code to connect your WhatsApp number with Suppermart.',
    sending: 'Sending verification code...',
    sentViaApiBadge: 'Verification code sent to your WhatsApp',
    fallbackBody:
      'Direct WhatsApp delivery is unavailable right now — enter this 4-digit code below to verify and save:',
    codeLabel: 'Code:',
    connectViaWhatsapp: 'Connect via WhatsApp',
    enterCodeLabel: 'Enter 4-digit code',
    verifyAndSave: 'Verify & Save Profile',
    verifying: 'Verifying & saving...',
    resendCode: 'Resend Code',
    resendIn: 'Resend in',
    secondsSuffix: 's',
    closeLabel: 'Close',
    errIncomplete: 'Please enter all 4 digits.',
    errExpired: 'This code has expired. Tap Resend Code to get a new one.',
    errTooMany: 'Too many incorrect attempts. Please request a new code.',
    errWrongPrefix: 'Incorrect code. Attempts remaining:',
    errSaveFailed: 'Code verified, but saving profile failed. Please try again.',
  },
} as const;

export function WhatsAppOtpModal({
  open,
  language,
  uid,
  phoneE164,
  formattedPhone,
  onClose,
  onVerified,
}: WhatsAppOtpModalProps) {
  const [digits, setDigits] = useState<[string, string, string, string]>(['', '', '', '']);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sentViaApi, setSentViaApi] = useState<boolean | null>(null);
  const [fallbackLink, setFallbackLink] = useState('');
  const [fallbackCode, setFallbackCode] = useState('');
  const [debugError, setDebugError] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([null, null, null, null]);
  const localOtpRef = useRef<StoredOtpRecord | null>(null);

  const isRtl = language === 'ku' || language === 'ar';
  const t = COPY[language] ?? COPY.ku;

  const dispatchOtp = useCallback(async () => {
    if (!phoneE164) return;
    setSending(true);
    setErrorMsg(null);
    setDebugError(null);
    setDigits(['', '', '', '']);

    const code = generateFourDigitOtp();
    const expiresAt = Date.now() + OTP_EXPIRY_MS;
    const activeUid = auth.currentUser?.uid || uid || 'local-device';

    const record: StoredOtpRecord = {
      code,
      phone: phoneE164,
      expiresAt,
      attempts: 0,
    };

    localOtpRef.current = record;
    writeSessionOtp(record);

    // Best-effort Firestore write wrapped in try/catch so rules or offline state never block OTP
    try {
      if (auth.currentUser) {
        await setDoc(doc(db, 'otpVerifications', phoneE164), {
          code,
          phone: phoneE164,
          uid: activeUid,
          expiresAt,
          attempts: 0,
          createdAt: serverTimestamp(),
        });
      }
    } catch {
      // sessionStorage (suppermart_pending_otp) remains authoritative fallback
    }

    const defaultFallbackLink = buildWhatsAppOtpFallbackLink(
      code,
      phoneE164,
      language,
      APP_CONFIG.supportWhatsappPhone
    );

    try {
      const res = await fetch('/.netlify/functions/send-whatsapp-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: phoneE164,
          phone: phoneE164,
          code,
          language,
        }),
      });

      const isJson = res.headers.get('content-type')?.includes('application/json') ?? false;

      if (res.ok && isJson) {
        const data = (await res.json()) as {
          sentViaApi?: boolean;
          debugError?: string;
          reason?: string;
          fallbackLink?: string;
        };

        if (data.sentViaApi === true) {
          setSentViaApi(true);
          setFallbackLink('');
          setFallbackCode('');
          setDebugError(null);
        } else {
          setSentViaApi(false);
          setFallbackLink(
            typeof data.fallbackLink === 'string' &&
              data.fallbackLink.startsWith('https://wa.me/')
              ? data.fallbackLink
              : defaultFallbackLink
          );
          setFallbackCode(code);
          const detail =
            (typeof data.debugError === 'string' && data.debugError.trim()) ||
            (typeof data.reason === 'string' && data.reason.trim()) ||
            null;
          setDebugError(detail);
        }
      } else {
        setSentViaApi(false);
        setFallbackLink(defaultFallbackLink);
        setFallbackCode(code);
        setDebugError(
          res.ok
            ? 'Preview endpoint returned non-JSON response.'
            : `Function endpoint returned HTTP ${res.status}.`
        );
      }
    } catch (err) {
      setSentViaApi(false);
      setFallbackLink(defaultFallbackLink);
      setFallbackCode(code);
      setDebugError(
        err instanceof Error ? err.message : 'Unable to reach OTP endpoint.'
      );
    } finally {
      setSending(false);
      setCooldownSec(OTP_RESEND_COOLDOWN_SEC);
      window.setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 60);
    }
  }, [language, phoneE164, uid]);

  // Issue a fresh OTP every time the modal opens
  useEffect(() => {
    if (!open) {
      setDigits(['', '', '', '']);
      setErrorMsg(null);
      setDebugError(null);
      setSentViaApi(null);
      setFallbackCode('');
      setFallbackLink('');
      setCooldownSec(0);
      return;
    }
    void dispatchOtp();
  }, [dispatchOtp, open]);

  // 60-second resend countdown
  useEffect(() => {
    if (!open || cooldownSec <= 0) return;
    const id = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownSec, open]);

  if (!open) return null;

  const handleDigitChange = (index: number, rawValue: string) => {
    const cleaned = normalizeDigits(rawValue).replace(/\D/g, '');
    setErrorMsg(null);

    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev] as [string, string, string, string];
        next[index] = '';
        return next;
      });
      return;
    }

    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 4).split('');
      setDigits((prev) => {
        const next = [...prev] as [string, string, string, string];
        for (let i = 0; i < chars.length && index + i < 4; i += 1) {
          next[index + i] = chars[i];
        }
        return next;
      });
      const focusIdx = Math.min(3, index + chars.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev] as [string, string, string, string];
      next[index] = cleaned;
      return next;
    });

    if (index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        setDigits((prev) => {
          const next = [...prev] as [string, string, string, string];
          next[index] = '';
          return next;
        });
      } else if (index > 0) {
        inputRefs.current[index - 1]?.focus();
        setDigits((prev) => {
          const next = [...prev] as [string, string, string, string];
          next[index - 1] = '';
          return next;
        });
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = normalizeDigits(e.clipboardData.getData('text')).replace(/\D/g, '');
    if (!text) return;
    e.preventDefault();
    const chars = text.slice(0, 4).split('');
    setDigits([
      chars[0] || '',
      chars[1] || '',
      chars[2] || '',
      chars[3] || '',
    ]);
    setErrorMsg(null);
    const focusIdx = Math.min(3, Math.max(0, chars.length - 1));
    inputRefs.current[focusIdx]?.focus();
  };

  const handleVerifySubmit = async (e: FormEvent) => {
    e.preventDefault();
    const entered = digits.join('');
    if (entered.length !== 4) {
      setErrorMsg(t.errIncomplete);
      return;
    }

    setVerifying(true);
    setErrorMsg(null);

    try {
      const sessionRecord = readSessionOtp(phoneE164);
      const fallbackRecord = localOtpRef.current ?? sessionRecord;

      let expectedCode = fallbackRecord?.code || '';
      let expiresAt = fallbackRecord?.expiresAt || 0;
      let attempts = fallbackRecord?.attempts || 0;
      let hasRemoteDoc = false;

      const otpRef = doc(db, 'otpVerifications', phoneE164);

      try {
        if (auth.currentUser) {
          const snap = await getDoc(otpRef);
          if (snap.exists()) {
            const data = snap.data();
            expectedCode = typeof data.code === 'string' ? data.code : expectedCode;
            expiresAt = typeof data.expiresAt === 'number' ? data.expiresAt : expiresAt;
            attempts = typeof data.attempts === 'number' ? data.attempts : attempts;
            hasRemoteDoc = true;
          }
        }
      } catch {
        // Use sessionStorage / localOtpRef fallback cleanly
      }

      if (!expectedCode || Date.now() > expiresAt) {
        setErrorMsg(t.errExpired);
        return;
      }

      if (attempts >= OTP_MAX_ATTEMPTS) {
        setErrorMsg(t.errTooMany);
        return;
      }

      if (entered !== expectedCode) {
        const nextAttempts = attempts + 1;
        const updatedRecord: StoredOtpRecord = {
          code: expectedCode,
          phone: phoneE164,
          expiresAt,
          attempts: nextAttempts,
        };
        localOtpRef.current = updatedRecord;
        writeSessionOtp(updatedRecord);

        try {
          if (hasRemoteDoc && auth.currentUser) {
            await updateDoc(otpRef, { attempts: nextAttempts });
          }
        } catch {
          // ignore Firestore permission or offline error
        }

        const remaining = Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts);
        setErrorMsg(
          remaining <= 0 ? t.errTooMany : `${t.errWrongPrefix} ${remaining}`
        );
        setDigits(['', '', '', '']);
        inputRefs.current[0]?.focus();
        return;
      }

      // Code matches! Clean up sessionStorage and Firestore doc (best-effort)
      clearSessionOtp();
      try {
        if (hasRemoteDoc && auth.currentUser) {
          void deleteDoc(otpRef).catch(() => undefined);
        }
      } catch {
        // ignore cleanup error
      }

      try {
        await onVerified({ phoneE164, verifiedAtMs: Date.now() });
      } catch {
        setErrorMsg(t.errSaveFailed);
      }
    } finally {
      setVerifying(false);
    }
  };

  const isCodeComplete = digits.every((d) => d.length === 1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsapp-otp-title"
      data-testid="whatsapp-otp-modal"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-[#ECFDF5]/60 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#059669] text-white shadow-sm">
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="whatsapp-otp-title"
                className="font-display text-base font-extrabold text-slate-950"
              >
                {t.title}
              </h2>
              <p
                dir="ltr"
                data-testid="whatsapp-otp-formatted-phone"
                className="mt-0.5 text-start font-mono text-xs font-bold text-[#065F46]"
              >
                {formattedPhone}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={verifying}
            aria-label={t.closeLabel}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleVerifySubmit} className="space-y-4 px-5 py-5">
          <p className="text-xs leading-relaxed text-slate-600">{t.subtitle}</p>

          {sending ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3 text-xs font-semibold text-emerald-800">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              <span>{t.sending}</span>
            </div>
          ) : sentViaApi === true ? (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{t.sentViaApiBadge}</span>
            </div>
          ) : sentViaApi === false ? (
            <div
              role="status"
              data-testid="whatsapp-otp-fallback-box"
              className="space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <p className="text-xs font-medium leading-relaxed text-amber-950">
                  {t.fallbackBody}
                </p>
              </div>

              {debugError && (
                <p
                  dir="ltr"
                  data-testid="whatsapp-otp-debug-error"
                  className="rounded-lg border border-amber-200 bg-amber-100/70 px-2.5 py-1.5 font-mono text-[11px] break-words text-amber-900"
                >
                  {debugError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/80 bg-white px-3 py-2">
                <span className="text-xs font-bold text-amber-900">
                  {t.codeLabel}
                </span>
                <span
                  dir="ltr"
                  data-testid="whatsapp-otp-active-code"
                  className="font-mono text-lg font-extrabold tracking-[0.25em] text-amber-950"
                >
                  {fallbackCode}
                </span>
              </div>

              {fallbackLink && (
                <a
                  href={fallbackLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="whatsapp-otp-connect-link"
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-xs font-extrabold text-white shadow-xs transition-transform hover:bg-[#1EBE5D] active:scale-[0.98]"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.connectViaWhatsapp}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              )}
            </div>
          ) : null}

          {/* 4-Digit Auto-Advancing Numeric Inputs */}
          <div className="space-y-2">
            <label className="block text-center text-xs font-bold text-slate-700">
              {t.enterCodeLabel}
            </label>
            <div dir="ltr" className="flex items-center justify-center gap-3">
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={4}
                  value={digit}
                  disabled={sending || verifying}
                  data-testid={`whatsapp-otp-digit-${idx}`}
                  aria-label={`Digit ${idx + 1}`}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  onPaste={handlePaste}
                  className="h-14 w-14 rounded-2xl border-2 border-slate-300 bg-slate-50 text-center font-mono text-2xl font-extrabold text-slate-950 transition-colors focus:border-[#059669] focus:bg-white focus:outline-none disabled:opacity-60"
                />
              ))}
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              data-testid="whatsapp-otp-error"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Primary CTA */}
          <button
            type="submit"
            data-testid="whatsapp-otp-verify-btn"
            disabled={!isCodeComplete || sending || verifying}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-extrabold text-white shadow-md shadow-emerald-900/15 transition-all hover:bg-[#047857] active:scale-[0.98] disabled:opacity-50"
          >
            {verifying ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{verifying ? t.verifying : t.verifyAndSave}</span>
          </button>

          {/* 60-Second Resend Timer */}
          <div className="flex items-center justify-center pt-1">
            {cooldownSec > 0 ? (
              <p
                data-testid="whatsapp-otp-cooldown"
                className="text-xs font-semibold tabular-nums text-slate-500"
              >
                {t.resendIn} {cooldownSec} {t.secondsSuffix}
              </p>
            ) : (
              <button
                type="button"
                data-testid="whatsapp-otp-resend-btn"
                disabled={sending || verifying}
                onClick={() => void dispatchOtp()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#059669] transition-colors hover:bg-emerald-50 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t.resendCode}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
