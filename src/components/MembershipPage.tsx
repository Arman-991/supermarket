import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useStoreConfig } from '../context/StoreConfigContext';
import { formatIqd } from '../i18n/format';
import {
  formatCodeInputWithDashes,
  normalizeMembershipCode,
  redeemMembershipCode,
  type RedeemMembershipErrorCode,
} from '../services/membershipService';
import type {
  CustomerCardMembership,
  Language,
  MembershipCardTierId,
  MembershipTierRule,
  UserProfile,
  VipMembershipProfile,
} from '../types/grocery';
import {
  MEMBERSHIP_TIER_ORDER,
  getLocalizedTierName,
  normalizeCustomerCardMembership,
} from '../utils/pricingEngine';
import {
  CardGeometricPatternSvg,
  CheckCircleSvg,
  EmvChipSvg,
  LockMinimalSvg,
} from './icons/BrandIcons';

interface MembershipPageProps {
  language: Language;
  uid: string | null;
  profile: UserProfile | null;
  activeVip: CustomerCardMembership | VipMembershipProfile | null;
  onBack: () => void;
  onOrderPhysicalCardToCart: (tierId: MembershipCardTierId) => void;
  onQuickOrderPhysicalCardCod?: (tierId: MembershipCardTierId) => Promise<void>;
  onVipActivated: (vip: CustomerCardMembership) => void;
}

interface TierCardTheme {
  surface: string;
  chipVariant: 'silver' | 'gold';
  hasGeoPattern?: 'platinum' | 'vip';
  titleClass: string;
  subtitleClass: string;
  captionClass: string;
  codeClass: string;
  stripClass: string;
  sampleCode: string;
  shortTierTitle: string;
  benefitStripEn: string;
  benefitStripKu: string;
  benefitStripAr: string;
}

const TIER_CARD_THEMES: Record<MembershipCardTierId, TierCardTheme> = {
  silver: {
    surface:
      'bg-gradient-to-br from-slate-100 via-slate-300 to-slate-400 text-slate-900 border border-white/80 shadow-lg shadow-slate-300/60',
    chipVariant: 'silver',
    titleClass: 'text-slate-900',
    subtitleClass: 'text-slate-600',
    captionClass: 'text-slate-700/80',
    codeClass: 'text-slate-800',
    stripClass: 'text-slate-700',
    sampleCode: 'SM-SLV-4821',
    shortTierTitle: 'SILVER',
    benefitStripEn: '3% OFF • 2% CASH BANK',
    benefitStripKu: '3% داشکاندن • 2% کاش بانک',
    benefitStripAr: 'خصم 3% • 2% كاش بنك',
  },
  gold: {
    surface:
      'bg-gradient-to-br from-amber-200 via-yellow-300 to-amber-500 text-amber-950 border border-amber-200 shadow-lg shadow-amber-400/35',
    chipVariant: 'gold',
    titleClass: 'text-amber-950',
    subtitleClass: 'text-amber-900/75',
    captionClass: 'text-amber-950/75',
    codeClass: 'text-amber-950',
    stripClass: 'text-amber-950/90',
    sampleCode: 'SM-GLD-7390',
    shortTierTitle: 'GOLD',
    benefitStripEn: '5% OFF • FAST DISPATCH',
    benefitStripKu: '5% داشکاندن • گەیاندنی خێرا',
    benefitStripAr: 'خصم 5% • توصيل سريع',
  },
  platinum: {
    surface:
      'bg-gradient-to-br from-teal-900 via-slate-900 to-slate-800 text-white border border-teal-400/50 shadow-xl shadow-slate-900/30',
    chipVariant: 'silver',
    hasGeoPattern: 'platinum',
    titleClass: 'text-white',
    subtitleClass: 'text-teal-200/80',
    captionClass: 'text-slate-300/80',
    codeClass: 'text-teal-100',
    stripClass: 'text-teal-200/90',
    sampleCode: 'SM-PLT-5104',
    shortTierTitle: 'PLATINUM',
    benefitStripEn: '7% OFF • FREE DELIVERY',
    benefitStripKu: '7% داشکاندن • گەیاندنی خۆڕایی',
    benefitStripAr: 'خصم 7% • توصيل مجاني',
  },
  vip: {
    surface:
      'bg-gradient-to-br from-zinc-900 via-neutral-950 to-emerald-950 text-amber-200 border-[1.5px] border-amber-400/75 shadow-xl shadow-black/30',
    chipVariant: 'gold',
    hasGeoPattern: 'vip',
    titleClass: 'text-amber-200',
    subtitleClass: 'text-amber-300/75',
    captionClass: 'text-emerald-200/75',
    codeClass: 'text-amber-100',
    stripClass: 'text-amber-300/90',
    sampleCode: 'SM-VIP-9988',
    shortTierTitle: 'VIP',
    benefitStripEn: '10% OFF • PRIORITY VIP • 7% CASH BANK',
    benefitStripKu: '10% داشکاندن • ئەولەویەتی VIP • 7% کاش بانک',
    benefitStripAr: 'خصم 10% • أولوية VIP • 7% كاش بنك',
  },
};

const COPY: Record<
  Language,
  {
    headerTitle: string;
    backAria: string;
    locked: string;
    active: string;
    normalUserLabel: string;
    memberSuffix: string;
    freeDeliveryLabel: string;
    cashBankLabel: string;
    offLabel: string;
    orderPhysicalCard: string;
    quickCodNote: string;
    quickCodDone: string;
    activateBtn: string;
    activatingBtn: string;
    activatedSuccess: string;
    validUntil: string;
    errors: Record<RedeemMembershipErrorCode, string>;
  }
> = {
  ku: {
    headerTitle: 'ئەندامێتی Suppermart',
    backAria: 'گەڕانەوە',
    locked: 'داخراوە',
    active: 'چالاکە',
    normalUserLabel: 'بەکارهێنەری ئاسایی:',
    memberSuffix: 'ئەندامی',
    freeDeliveryLabel: 'گەیاندنی خۆڕایی',
    cashBankLabel: 'کاش بانک',
    offLabel: 'داشکاندن',
    orderPhysicalCard: 'داواکردنی کارتی فیزیکی',
    quickCodNote: 'داواکردنی خێرا (COD)',
    quickCodDone: 'داواکاری کارتی فیزیکیت تۆمارکرا! شۆفێر دەیهێنێتە بەر دەرگات.',
    activateBtn: 'چالاککردن',
    activatingBtn: 'پشکنین…',
    activatedSuccess: 'پیرۆزە! کارتی ئەندامێتیت بە سەرکەوتوویی چالاک کرا.',
    validUntil: 'بەردەوامە تا',
    errors: {
      empty: 'تکایە کۆدی سەر کارتی فیزیکییەکەت بنووسە.',
      not_authenticated: 'تکایە ساتێک چاوەڕوان بە و دووبارە هەوڵبدەرەوە.',
      not_found: 'ئەم کۆدە نەدۆزرایەوە. تکایە دڵنیابە لە نووسینی دروستی کۆدەکە.',
      already_used: 'ئەم کۆدە پێشتر بەکارهێنراوە.',
      revoked: 'ئەم کۆدە ڕاگیراوە. پەیوەندی بە خزمەتگوزاری کڕیاران بکە.',
      expired: 'ماوەی ئەم کۆدە بەسەرچووە.',
      unknown: 'کێشەیەک ڕوویدا لە چالاککردنی کۆدەکە.',
    },
  },
  ar: {
    headerTitle: 'عضوية Suppermart',
    backAria: 'رجوع',
    locked: 'مقفل',
    active: 'مفعّل',
    normalUserLabel: 'المستخدم العادي:',
    memberSuffix: 'عضو',
    freeDeliveryLabel: 'توصيل مجاني',
    cashBankLabel: 'كاش بنك',
    offLabel: 'خصم',
    orderPhysicalCard: 'اطلب البطاقة الفعلية',
    quickCodNote: 'طلب فوري (COD)',
    quickCodDone: 'تم تسجيل طلب بطاقتك الفعلية! سيصلها السائق لباب منزلك.',
    activateBtn: 'تفعيل',
    activatingBtn: 'جاري التحقق…',
    activatedSuccess: 'مبروك! تم تفعيل بطاقة العضوية بنجاح.',
    validUntil: 'صالحة حتى',
    errors: {
      empty: 'يرجى إدخال الكود المطبوع على البطاقة.',
      not_authenticated: 'يرجى الانتظار لحظة ثم إعادة المحاولة.',
      not_found: 'هذا الكود غير صحيح أو غير موجود.',
      already_used: 'تم استخدام هذا الكود مسبقاً.',
      revoked: 'تم إيقاف هذا الكود.',
      expired: 'انتهت صلاحية هذا الكود.',
      unknown: 'حدث خطأ أثناء تفعيل الكود.',
    },
  },
  en: {
    headerTitle: 'SupperMart Membership',
    backAria: 'Back',
    locked: 'Locked',
    active: 'Active',
    normalUserLabel: 'Normal User:',
    memberSuffix: 'Member:',
    freeDeliveryLabel: 'Free Delivery',
    cashBankLabel: 'Cash Bank',
    offLabel: 'Off',
    orderPhysicalCard: 'Order Physical Card',
    quickCodNote: '1-Tap Order (COD)',
    quickCodDone: 'Your physical Membership Card order is confirmed via COD!',
    activateBtn: 'Activate',
    activatingBtn: 'Checking…',
    activatedSuccess: 'Membership Activated! Your perks now apply automatically in Cart.',
    validUntil: 'Valid until',
    errors: {
      empty: 'Please enter the printed code from your physical card.',
      not_authenticated: 'Setting up your session — please tap Activate again.',
      not_found: 'Code not found. Double-check the printed code on your card.',
      already_used: 'This membership code has already been redeemed.',
      revoked: 'This membership code has been disabled.',
      expired: 'This membership code has expired.',
      unknown: 'Could not activate this code right now. Please try again.',
    },
  },
};

export function MembershipPage({
  language,
  uid,
  profile,
  activeVip,
  onBack,
  onOrderPhysicalCardToCart,
  onQuickOrderPhysicalCardCod,
  onVipActivated,
}: MembershipPageProps) {
  const { storeConfig } = useStoreConfig();
  const tiers = storeConfig.membershipTiers;
  const normalRules = storeConfig.normalUserRules;
  const copy = COPY[language] ?? COPY.ku;
  const dir = language === 'en' ? 'ltr' : 'rtl';

  const normalizedActive = useMemo(
    () => normalizeCustomerCardMembership(activeVip, tiers),
    [activeVip, tiers]
  );

  const [justActivated, setJustActivated] =
    useState<CustomerCardMembership | null>(null);
  const effectiveMembership = justActivated ?? normalizedActive;
  const isMemberActive = Boolean(
    effectiveMembership &&
      effectiveMembership.active &&
      effectiveMembership.expiresAt > Date.now()
  );

  const [selectedTierId, setSelectedTierId] = useState<MembershipCardTierId>(
    () =>
      isMemberActive && effectiveMembership
        ? effectiveMembership.tierId
        : 'vip'
  );
  const [codeInput, setCodeInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [orderingCod, setOrderingCod] = useState(false);
  const [codOrderPlaced, setCodOrderPlaced] = useState(false);

  const deckRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<MembershipCardTierId, HTMLDivElement | null>>({
    silver: null,
    gold: null,
    platinum: null,
    vip: null,
  });
  const scrollTimerRef = useRef<number | null>(null);

  const selectedTier: MembershipTierRule = tiers[selectedTierId];
  const selectedTierShort =
    selectedTierId === 'vip'
      ? 'VIP'
      : selectedTierId.charAt(0).toUpperCase() + selectedTierId.slice(1);
  const selectedTierLocalizedName = getLocalizedTierName(selectedTier, language);
  const hasSavedProfile = Boolean(
    profile?.fullName && profile?.phoneNormalized && profile?.addressText
  );

  const scrollCardToCenter = (
    tierId: MembershipCardTierId,
    behavior: ScrollBehavior
  ) => {
    const deck = deckRef.current;
    const cardEl = cardRefs.current[tierId];
    if (!deck || !cardEl) return;
    cardEl.scrollIntoView({
      behavior,
      inline: 'center',
      block: 'nearest',
    });
  };

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      scrollCardToCenter(selectedTierId, 'auto');
    });
    return () => window.cancelAnimationFrame(raf);
    // Align initial selected card cleanly on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectTier = (tierId: MembershipCardTierId) => {
    setSelectedTierId(tierId);
    setCodOrderPlaced(false);
    scrollCardToCenter(tierId, 'smooth');
  };

  const handleDeckScroll = () => {
    if (scrollTimerRef.current) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      const deck = deckRef.current;
      if (!deck) return;
      const deckRect = deck.getBoundingClientRect();
      const deckCenter = deckRect.left + deckRect.width / 2;
      let closest: MembershipCardTierId = selectedTierId;
      let minDist = Number.POSITIVE_INFINITY;
      for (const tid of MEMBERSHIP_TIER_ORDER) {
        const el = cardRefs.current[tid];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const center = rect.left + rect.width / 2;
        const dist = Math.abs(center - deckCenter);
        if (dist < minDist) {
          minDist = dist;
          closest = tid;
        }
      }
      if (closest !== selectedTierId) {
        setSelectedTierId(closest);
        setCodOrderPlaced(false);
      }
    }, 90);
  };

  const handleRedeemSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const normalized = normalizeMembershipCode(codeInput);
    if (!normalized || normalized.length < 4) {
      setErrorMsg(copy.errors.empty);
      return;
    }

    setRedeeming(true);
    try {
      const res = await redeemMembershipCode(
        normalized,
        {
          uid,
          fullName: profile?.fullName || 'Suppermart Member',
          phoneDisplay: profile?.phoneDisplay || '',
        },
        tiers
      );
      if (!res.ok || !res.membership) {
        const errKey: RedeemMembershipErrorCode = res.errorCode ?? 'unknown';
        setErrorMsg(copy.errors[errKey] ?? copy.errors.unknown);
        return;
      }
      setJustActivated(res.membership);
      setSelectedTierId(res.membership.tierId);
      setCodeInput('');
      onVipActivated(res.membership);
      scrollCardToCenter(res.membership.tierId, 'smooth');
    } finally {
      setRedeeming(false);
    }
  };

  const handleOrderPrimary = async () => {
    if (hasSavedProfile && onQuickOrderPhysicalCardCod) {
      setOrderingCod(true);
      setErrorMsg(null);
      try {
        await onQuickOrderPhysicalCardCod(selectedTierId);
        setCodOrderPlaced(true);
        return;
      } catch {
        // Fallback smoothly into Cart Drawer checkout
      } finally {
        setOrderingCod(false);
      }
    }
    onOrderPhysicalCardToCart(selectedTierId);
  };

  const selectedMemberRowLabel =
    language === 'en'
      ? `${selectedTierShort} ${copy.memberSuffix}`
      : `${copy.memberSuffix} ${selectedTierLocalizedName}:`;

  const selectedTierSubtitle =
    language === 'ku'
      ? `${copy.freeDeliveryLabel} • ${selectedTier.discountPercent}% ${copy.offLabel} • ${selectedTier.cashBankPercent}% ${copy.cashBankLabel}`
      : language === 'ar'
        ? `${copy.freeDeliveryLabel} • ${copy.offLabel} ${selectedTier.discountPercent}% • ${selectedTier.cashBankPercent}% ${copy.cashBankLabel}`
        : `${copy.freeDeliveryLabel} • ${selectedTier.discountPercent}% ${copy.offLabel} • ${selectedTier.cashBankPercent}% ${copy.cashBankLabel}`;

  const normalBaselineSubtitle = `${copy.freeDeliveryLabel} • ${normalRules.cashBankPercent}% ${copy.cashBankLabel}`;

  return (
    <div
      dir={dir}
      data-testid="membership-page"
      className="mx-auto min-h-[100dvh] w-full max-w-md bg-white pb-28 text-slate-900"
    >
      {/* 1. MINIMAL CLEAN WHITE HEADER (NO GREEN BANNER) */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-100 bg-white/95 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur-md">
        <button
          type="button"
          data-testid="membership-back-btn"
          aria-label={copy.backAria}
          onClick={onBack}
          className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 active:scale-95"
        >
          <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
        </button>

        <h1 className="font-display text-base font-black tracking-tight text-slate-900 sm:text-lg">
          {copy.headerTitle}
        </h1>

        <div className="h-10 w-10" aria-hidden="true" />
      </header>

      {/* 2. SLEEK 4-TIER SEGMENTED SELECTOR BAR */}
      <div
        role="tablist"
        aria-label="Membership tiers"
        className="mx-4 mt-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1"
      >
        {MEMBERSHIP_TIER_ORDER.map((tid) => {
          const isSelected = tid === selectedTierId;
          const label =
            tid === 'vip' ? 'VIP' : tid.charAt(0).toUpperCase() + tid.slice(1);
          return (
            <button
              key={tid}
              type="button"
              role="tab"
              aria-selected={isSelected}
              data-testid={`membership-tier-tab-${tid}`}
              onClick={() => handleSelectTier(tid)}
              className={`min-h-[38px] rounded-lg px-2 text-xs transition active:scale-[0.98] ${
                isSelected
                  ? 'bg-white font-bold text-slate-900 shadow-sm'
                  : 'font-semibold text-slate-500 hover:text-slate-800'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* 3. SWIPEABLE LUXURY METALLIC PHYSICAL CARD DECK (PEEKING LEFT & RIGHT) */}
      <div
        ref={deckRef}
        onScroll={handleDeckScroll}
        data-testid="membership-card-deck"
        className="no-scrollbar flex snap-x snap-mandatory items-center gap-3 overflow-x-auto px-8 pb-4 pt-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {MEMBERSHIP_TIER_ORDER.map((tid) => {
          const theme = TIER_CARD_THEMES[tid];
          const rule = tiers[tid];
          const isOwned =
            isMemberActive && effectiveMembership?.tierId === tid;
          const isSelected = tid === selectedTierId;
          const displayCode =
            isOwned && effectiveMembership?.code
              ? effectiveMembership.code
              : theme.sampleCode;
          const benefitStrip =
            language === 'ku'
              ? theme.benefitStripKu
              : language === 'ar'
                ? theme.benefitStripAr
                : theme.benefitStripEn;

          return (
            <div
              key={tid}
              ref={(el) => {
                cardRefs.current[tid] = el;
              }}
              data-testid={`membership-card-${tid}`}
              onClick={() => handleSelectTier(tid)}
              className={`relative w-[82vw] max-w-[330px] shrink-0 snap-center cursor-pointer transition-transform duration-300 ${
                isSelected ? 'scale-100' : 'scale-[0.95] opacity-85'
              }`}
            >
              {/* TOP-CENTER STATUS PILL OVERLAPPING CARD EDGE */}
              <div className="pointer-events-none absolute -top-3 left-1/2 z-20 -translate-x-1/2">
                {isOwned ? (
                  <span
                    data-testid={`membership-card-unlocked-${tid}`}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-400/60 bg-emerald-600 px-3 py-0.5 text-xs font-bold text-white shadow-sm"
                  >
                    <CheckCircleSvg className="h-3.5 w-3.5 text-amber-200" />
                    <span>{copy.active}</span>
                  </span>
                ) : (
                  <span
                    data-testid={`membership-card-locked-${tid}`}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-white/90 px-3 py-0.5 text-xs font-bold text-slate-700 shadow-sm backdrop-blur-md"
                  >
                    <LockMinimalSvg className="h-3.5 w-3.5 text-slate-600" />
                    <span>{copy.locked}</span>
                  </span>
                )}
              </div>

              {/* ISO PHYSICAL CARD SURFACE (1.586:1 ASPECT RATIO) */}
              <div
                className={`relative flex aspect-[1.586/1] w-full flex-col justify-between overflow-hidden rounded-2xl p-4 ${theme.surface}`}
              >
                {/* Luxury subtle geometric accent lines on Platinum & VIP */}
                {theme.hasGeoPattern && (
                  <CardGeometricPatternSvg variant={theme.hasGeoPattern} />
                )}

                {/* Soft specular sheen */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -end-12 -top-12 h-36 w-36 rounded-full bg-white/15 blur-2xl"
                />

                {/* TOP-START: Logo + Tier Title & MEMBERSHIP */}
                <div className="relative z-10 flex items-center gap-2.5 pt-1">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/95 p-1 shadow-xs">
                    <img
                      src="/logo-icon.png"
                      alt="Suppermart"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 leading-tight">
                    <p
                      className={`font-display text-xs font-black tracking-[0.14em] ${theme.titleClass}`}
                    >
                      {theme.shortTierTitle}
                    </p>
                    <p
                      className={`text-[9px] font-bold uppercase tracking-[0.18em] ${theme.subtitleClass}`}
                    >
                      MEMBERSHIP
                    </p>
                  </div>
                </div>

                {/* MIDDLE ROW: EMV Chip (Start) + Embossed Tier Name (End) */}
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <EmvChipSvg
                    variant={theme.chipVariant}
                    className="h-8 w-10 shrink-0 drop-shadow-xs"
                  />
                  <div className="min-w-0 text-end">
                    <p
                      className={`font-display text-2xl font-black leading-none tracking-wide ${theme.titleClass}`}
                    >
                      {theme.shortTierTitle}
                    </p>
                    <p
                      dir="ltr"
                      className={`mt-1 text-[8px] font-bold uppercase tracking-[0.12em] ${theme.captionClass}`}
                    >
                      PHYSICAL MEMBER CARD • SupperMart
                    </p>
                  </div>
                </div>

                {/* BOTTOM-START: Embossed Monospace Code + 1-Line Benefit Strip */}
                <div className="relative z-10 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      dir="ltr"
                      className={`font-mono text-xs font-extrabold tracking-[0.16em] tabular-nums ${theme.codeClass}`}
                    >
                      {displayCode}
                    </p>
                    <span
                      dir="ltr"
                      className={`text-[10px] font-extrabold tabular-nums ${theme.subtitleClass}`}
                    >
                      {formatIqd(rule.priceIqd, language)}
                    </span>
                  </div>
                  <p
                    className={`truncate text-[9px] font-bold tracking-wider ${theme.stripClass}`}
                  >
                    {benefitStrip}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. SINGLE-COLUMN COMPARISON CARD + ORDER PHYSICAL CARD CTA */}
      <section
        data-testid="membership-comparison-card"
        className="mx-4 rounded-2xl border border-emerald-100/90 bg-amber-50/35 p-4 shadow-sm"
      >
        {/* Row 1: Current Normal User Limits */}
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-slate-500">
            {copy.normalUserLabel}
          </p>
          <p className="font-display text-xl font-black text-slate-900 tabular-nums">
            <bdi dir="ltr">{formatIqd(normalRules.freeDeliveryMinIqd, language)}</bdi>
          </p>
          <p className="text-xs font-medium text-slate-600">
            {normalBaselineSubtitle}
          </p>
        </div>

        <div className="my-3 border-t border-slate-200/70" />

        {/* Row 2: Selected Tier Live Benefits */}
        <div className="space-y-0.5">
          <p className="text-xs font-bold text-[#059669]">
            {selectedMemberRowLabel}
          </p>
          <p className="font-display text-2xl font-black text-slate-900 tabular-nums">
            <bdi dir="ltr">{formatIqd(selectedTier.freeDeliveryMinIqd, language)}</bdi>
          </p>
          <p className="text-xs font-semibold text-emerald-900/90">
            {selectedTierSubtitle}
          </p>
        </div>

        {/* Active Expiry Note if customer already owns this tier */}
        {isMemberActive && effectiveMembership?.tierId === selectedTierId && (
          <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-100/70 px-3 py-2 text-xs font-bold text-emerald-900">
            <CheckCircleSvg className="h-4 w-4 shrink-0 text-[#059669]" />
            <span>
              {copy.validUntil}{' '}
              <bdi dir="ltr" className="tabular-nums">
                {new Date(effectiveMembership.expiresAt).toLocaleDateString()}
              </bdi>
            </span>
          </div>
        )}

        {/* Primary CTA Button Inside Bottom of Comparison Card */}
        <button
          type="button"
          data-testid="membership-order-card-btn"
          disabled={orderingCod}
          onClick={() => void handleOrderPrimary()}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#059669] py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
        >
          {orderingCod ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : null}
          <span>{copy.orderPhysicalCard}</span>
          <span
            dir="ltr"
            className="rounded-md bg-white/20 px-2 py-0.5 text-xs font-black tabular-nums"
          >
            {formatIqd(selectedTier.priceIqd, language)}
          </span>
        </button>

        {codOrderPlaced && (
          <div
            role="status"
            className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900"
          >
            <CheckCircleSvg className="h-4 w-4 shrink-0 text-[#059669]" />
            <span>{copy.quickCodDone}</span>
          </div>
        )}
      </section>

      {/* 5. COMPACT INLINE PRINTED CODE ACTIVATION BAR */}
      <form
        onSubmit={(e) => void handleRedeemSubmit(e)}
        data-testid="membership-activate-form"
        className="mx-4 mt-3 flex items-center gap-2"
      >
        <input
          type="text"
          dir="ltr"
          data-testid="membership-code-input"
          value={codeInput}
          onChange={(e) => {
            setErrorMsg(null);
            setCodeInput(formatCodeInputWithDashes(e.target.value));
          }}
          placeholder="SM-VIP-XXXX"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold uppercase tracking-wider text-slate-900 placeholder:text-slate-400 focus:border-[#059669] focus:outline-none"
        />
        <button
          type="submit"
          data-testid="membership-activate-btn"
          disabled={redeeming}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-800 shadow-xs transition hover:border-[#059669] hover:text-[#059669] active:scale-[0.98] disabled:opacity-60"
        >
          {redeeming ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>{copy.activatingBtn}</span>
            </>
          ) : (
            <span>{copy.activateBtn}</span>
          )}
        </button>
      </form>

      {/* Inline Code Activation Status / Error Feedback */}
      {errorMsg && (
        <p
          role="alert"
          data-testid="membership-activate-error"
          className="mx-4 mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
        >
          {errorMsg}
        </p>
      )}

      {justActivated && (
        <div
          role="status"
          data-testid="membership-activate-success"
          className="mx-4 mt-2 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-900"
        >
          <CheckCircleSvg className="h-4 w-4 shrink-0 text-[#059669]" />
          <span>{copy.activatedSuccess}</span>
        </div>
      )}
    </div>
  );
}
