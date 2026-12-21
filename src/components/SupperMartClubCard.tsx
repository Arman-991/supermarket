import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  Crown,
  Gift,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { CrownVipSvg } from './icons/BrandIcons';
import { formatIqd } from '../i18n/format';
import type {
  ClubSettingsConfig,
  Language,
  MembershipTier,
  UserProfile,
} from '../types/grocery';
import {
  DEFAULT_CLUB_CONFIG,
  buildClubMemberId,
  buildMembershipUpgradeWhatsAppUrl,
  buildPlatinumConciergeWhatsAppUrl,
  evaluateUserClubStatus,
} from '../utils/clubEngine';

interface SupperMartClubCardProps {
  language: Language;
  profile: UserProfile | null;
  clubConfig?: ClubSettingsConfig;
  pendingUpgradeTier?: 'gold' | 'platinum' | null;
  onAttachUpgradeToCart?: (tier: 'gold' | 'platinum') => void;
  onClearPendingUpgrade?: () => void;
  compact?: boolean;
}

const COPY = {
  en: {
    brand: 'SUPPERMART CLUB',
    silver: 'Silver',
    gold: 'Gold',
    platinum: 'Platinum VIP',
    currentTier: 'Active Card',
    previewTier: 'Preview',
    memberId: 'Member ID',
    foundingBadge: 'Founding 500',
    daysLeft: 'days left',
    freeForever: 'Starter Free',
    introWindow: '14-Day Free Delivery Active',
    overduePause: 'Free delivery perks paused while Flex 70/30 balance is overdue.',
    unlockGold: 'Spend {amount} more this month to unlock FREE Gold!',
    unlockPlatinum: 'Spend {amount} more lifetime to unlock FREE Platinum VIP!',
    platinumUnlocked: 'Top VIP Tier Active — All Perks Unlocked',
    upgradeGoldCta: 'Upgrade to Gold ({price})',
    upgradePlatinumCta: 'Go Platinum ({price})',
    addedToCod: 'Added to Next COD Order',
    removeUpgrade: 'Remove',
    whatsappUpgrade: 'Confirm via WhatsApp',
    conciergeCta: 'Priority WhatsApp Concierge',
    perks: {
      silverDeliveryIntro: 'Free delivery ≥ 15k (14d)',
      silverDeliveryReg: 'Free delivery ≥ 30k',
      goldDelivery: 'Free delivery ≥ 15k (30d)',
      platinumDelivery: 'Unlimited 0-min Free Delivery',
      cashback: '{pct}% Cash Bank',
      highMargin: '{pct}% High-Margin Off',
      flashDeals: 'Weekly Flash Deals',
      priorityPick: '30-MIN Priority Pick',
      mysteryGift: 'Monthly Mystery Gift',
      vipWholesale: 'VIP Wholesale Bundles',
    },
    guestName: 'SupperMart Member',
  },
  ku: {
    brand: 'کلەبی سۆپەرمارت',
    silver: 'زیو',
    gold: 'زێڕین',
    platinum: 'پلاتینیۆم VIP',
    currentTier: 'کارتی چالاک',
    previewTier: 'پێشبینین',
    memberId: 'ژمارەی ئەندام',
    foundingBadge: 'دامەزرێنەری ٥٠٠',
    daysLeft: 'ڕۆژ ماوە',
    freeForever: 'بێبەرامبەر',
    introWindow: 'گەیاندنی بێبەرامبەری ١٤ ڕۆژە چالاکە',
    overduePause: 'گەیاندنی بێبەرامبەر ڕاگیراوە تا قەرزی فلێکس ٧٠/٣٠ دەدرێتەوە.',
    unlockGold: '{amount}ی تر خەرج بکە ئەم مانگە بۆ کارتی زێڕینی بێبەرامبەر!',
    unlockPlatinum: '{amount}ی تر خەرج بکە بۆ پلاتینیۆم VIPی بێبەرامبەر!',
    platinumUnlocked: 'بەرزترین پلەی VIP چالاکە — هەموو ئیمتیازەکان کراوەن',
    upgradeGoldCta: 'بەرزی بکەرەوە بۆ زێڕین ({price})',
    upgradePlatinumCta: 'ببە پلاتینیۆم ({price})',
    addedToCod: 'زیادکرا بۆ داواکاری داهاتوو',
    removeUpgrade: 'لابردن',
    whatsappUpgrade: 'دڵنیاکردنەوە بە واتساپ',
    conciergeCta: 'خزمەتگوزاری تایبەتی واتساپ',
    perks: {
      silverDeliveryIntro: 'گەیاندنی بێبەرامبەر ≥ ١٥ هەزار (١٤ ڕۆژ)',
      silverDeliveryReg: 'گەیاندنی بێبەرامبەر ≥ ٣٠ هەزار',
      goldDelivery: 'گەیاندنی بێبەرامبەر ≥ ١٥ هەزار (٣٠ ڕۆژ)',
      platinumDelivery: 'گەیاندنی بێبەرامبەری بێسنوور',
      cashback: '{pct}٪ بانکی کاش',
      highMargin: '{pct}٪ داشکاندنی بەشە تایبەتەکان',
      flashDeals: 'داشکاندنی هەفتانە',
      priorityPick: 'ئامادەکردنی ٣٠ خولەکی',
      mysteryGift: 'دیاری مانگانەی تایبەت',
      vipWholesale: 'باندڵی کۆمەڵی VIP',
    },
    guestName: 'ئەندامی سۆپەرمارت',
  },
  ar: {
    brand: 'نادي سوبـرمارت',
    silver: 'فضية',
    gold: 'ذهبية',
    platinum: 'بلاتينيوم VIP',
    currentTier: 'البطاقة الفعّالة',
    previewTier: 'معاينة',
    memberId: 'رقم العضوية',
    foundingBadge: 'المؤسسين 500',
    daysLeft: 'يوم متبقي',
    freeForever: 'مجانية دائماً',
    introWindow: 'التوصيل المجاني لأول 14 يوماً فعّال',
    overduePause: 'مزايا التوصيل المجاني متوقفة مؤقتاً حتى تسديد رصيد فليكس 70/30.',
    unlockGold: 'أنفق {amount} إضافية هذا الشهر لفتح الذهبية مجاناً!',
    unlockPlatinum: 'أنفق {amount} إضافية إجمالاً لفتح بلاتينيوم VIP مجاناً!',
    platinumUnlocked: 'أعلى فئة VIP فعّالة — جميع المزايا مفتوحة',
    upgradeGoldCta: 'الترقية للذهبية ({price})',
    upgradePlatinumCta: 'الترقية لبلاتينيوم ({price})',
    addedToCod: 'أُضيفت لطلبك القادم عند الاستلام',
    removeUpgrade: 'إزالة',
    whatsappUpgrade: 'تأكيد عبر واتساب',
    conciergeCta: 'خدمة كونسيرج واتساب الأولوية',
    perks: {
      silverDeliveryIntro: 'توصيل مجاني ≥ 15 ألف (14 يوماً)',
      silverDeliveryReg: 'توصيل مجاني ≥ 30 ألف',
      goldDelivery: 'توصيل مجاني ≥ 15 ألف (30 يوماً)',
      platinumDelivery: 'توصيل مجاني غير محدود بلا حد أدنى',
      cashback: '{pct}% كاش بنك',
      highMargin: 'خصم {pct}% على الفئات المختارة',
      flashDeals: 'عروض فلاش أسبوعية',
      priorityPick: 'تجهيز أولوية 30 دقيقة',
      mysteryGift: 'هدية شهرية مفاجئة',
      vipWholesale: 'عروض الجملة VIP',
    },
    guestName: 'عضو سوبـرمارت',
  },
} as const;

const TIER_ORDER: MembershipTier[] = ['silver', 'gold', 'platinum'];

export function SupperMartClubCard({
  language,
  profile,
  clubConfig,
  pendingUpgradeTier = null,
  onAttachUpgradeToCart,
  onClearPendingUpgrade,
  compact = false,
}: SupperMartClubCardProps) {
  const cfg = clubConfig ?? DEFAULT_CLUB_CONFIG;
  const c = COPY[language] ?? COPY.ku;

  const status = useMemo(
    () => evaluateUserClubStatus(profile, cfg),
    [profile, cfg]
  );

  const [selectedTab, setSelectedTab] = useState<MembershipTier>(status.tier);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const memberId = useMemo(
    () => buildClubMemberId(profile?.uid || profile?.phoneNormalized || 'guest'),
    [profile?.uid, profile?.phoneNormalized]
  );

  const memberName =
    profile?.fullName?.trim() || profile?.name?.trim() || c.guestName;

  const isViewingActive = selectedTab === status.tier;

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0]?.clientX ?? null);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX;
    const diff = endX - touchStartX;
    setTouchStartX(null);
    if (Math.abs(diff) < 38) return;
    const currentIdx = TIER_ORDER.indexOf(selectedTab);
    const isRtl = language === 'ku' || language === 'ar';
    const nextDelta = (diff < 0 ? 1 : -1) * (isRtl ? -1 : 1);
    const nextIdx = Math.max(0, Math.min(TIER_ORDER.length - 1, currentIdx + nextDelta));
    setSelectedTab(TIER_ORDER[nextIdx]);
  };

  const cardSurfaceClass =
    selectedTab === 'platinum'
      ? 'border-amber-400/50 bg-gradient-to-br from-[#064E3B] via-[#072C24] to-[#0F172A] text-white shadow-[0_12px_32px_rgba(6,78,59,0.28)]'
      : selectedTab === 'gold'
        ? 'border-amber-600/40 bg-gradient-to-br from-[#FEF08A] via-[#F59E0B] to-[#B45309] text-[#141A15] shadow-[0_12px_30px_rgba(245,158,11,0.25)]'
        : 'border-slate-200/90 bg-gradient-to-br from-slate-50 via-white to-slate-100 text-slate-900 shadow-sm';

  const subtleBadgeClass =
    selectedTab === 'platinum'
      ? 'bg-amber-400/15 text-amber-200 border border-amber-300/35'
      : selectedTab === 'gold'
        ? 'bg-[#141A15]/12 text-[#141A15] border border-[#141A15]/20'
        : 'bg-emerald-700/10 text-emerald-800 border border-emerald-700/20';

  const perkChipClass =
    selectedTab === 'platinum'
      ? 'bg-white/10 text-emerald-50 border border-white/15'
      : selectedTab === 'gold'
        ? 'bg-[#141A15]/10 text-[#141A15] border border-[#141A15]/15'
        : 'bg-slate-900/5 text-slate-800 border border-slate-200';

  const viewedPerks = useMemo(() => {
    if (selectedTab === 'platinum') {
      return [
        { icon: Truck, label: c.perks.platinumDelivery },
        {
          icon: CrownVipSvg,
          label: c.perks.cashback.replace('{pct}', String(cfg.platinumCashbackPct)),
        },
        {
          icon: Award,
          label: c.perks.highMargin.replace('{pct}', String(cfg.platinumHighMarginDiscountPct)),
        },
        { icon: Zap, label: c.perks.priorityPick },
        { icon: Gift, label: c.perks.mysteryGift },
        { icon: Crown, label: c.perks.vipWholesale },
      ];
    }
    if (selectedTab === 'gold') {
      return [
        { icon: Truck, label: c.perks.goldDelivery },
        {
          icon: CrownVipSvg,
          label: c.perks.cashback.replace('{pct}', String(cfg.goldCashbackPct)),
        },
        {
          icon: Award,
          label: c.perks.highMargin.replace('{pct}', String(cfg.goldHighMarginDiscountPct)),
        },
        { icon: Zap, label: c.perks.priorityPick },
      ];
    }
    return [
      {
        icon: Truck,
        label: status.inSilverIntroWindow
          ? c.perks.silverDeliveryIntro
          : c.perks.silverDeliveryReg,
      },
      {
        icon: CrownVipSvg,
        label: c.perks.cashback.replace('{pct}', String(cfg.silverCashbackPct)),
      },
      { icon: ShieldCheck, label: c.perks.flashDeals },
    ];
  }, [selectedTab, c, cfg, status.inSilverIntroWindow]);

  const progressInfo = useMemo(() => {
    if (status.tier === 'platinum') {
      return {
        pct: 100,
        label: c.platinumUnlocked,
        current: status.cumulativeSpendIqd,
        target: cfg.platinumAutoUnlockCumulativeSpendIqd,
      };
    }
    if (status.tier === 'gold') {
      return {
        pct: status.platinumProgressPct,
        label: c.unlockPlatinum.replace(
          '{amount}',
          formatIqd(status.remainingForFreePlatinumIqd, language)
        ),
        current: status.cumulativeSpendIqd,
        target: cfg.platinumAutoUnlockCumulativeSpendIqd,
      };
    }
    return {
      pct: status.goldProgressPct,
      label: c.unlockGold.replace(
        '{amount}',
        formatIqd(status.remainingForFreeGoldIqd, language)
      ),
      current: status.monthlySpendIqd,
      target: cfg.goldAutoUnlockMonthlySpendIqd,
    };
  }, [status, c, cfg, language]);

  const canUpgradeGold = status.tier === 'silver';
  const canUpgradePlatinum = status.tier !== 'platinum';

  const whatsappGoldUrl = buildMembershipUpgradeWhatsAppUrl({
    user: profile,
    targetTier: 'gold',
    lang: language,
    config: cfg,
  });

  const whatsappPlatinumUrl = buildMembershipUpgradeWhatsAppUrl({
    user: profile,
    targetTier: 'platinum',
    lang: language,
    config: cfg,
  });

  const conciergeUrl = buildPlatinumConciergeWhatsAppUrl({
    user: profile,
    lang: language,
    config: cfg,
  });

  if (!cfg.enabled) return null;

  return (
    <section
      data-testid="suppermart-club-card"
      className="space-y-2.5"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Tier switcher tabs */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/90 p-1">
          {TIER_ORDER.map((tier) => {
            const active = selectedTab === tier;
            const isOwned = status.tier === tier;
            const tierLabel =
              tier === 'platinum' ? c.platinum : tier === 'gold' ? c.gold : c.silver;
            return (
              <button
                key={tier}
                type="button"
                data-testid={`club-tab-${tier}`}
                onClick={() => setSelectedTab(tier)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-all ${
                  active
                    ? tier === 'platinum'
                      ? 'bg-[#064E3B] text-amber-200 shadow-xs'
                      : tier === 'gold'
                        ? 'bg-amber-500 text-[#141A15] shadow-xs'
                        : 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tier === 'platinum' && <Crown className="h-3 w-3" aria-hidden="true" />}
                {tier === 'gold' && <Award className="h-3 w-3" aria-hidden="true" />}
                <span>{tierLabel}</span>
                {isOwned && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      active && tier === 'platinum' ? 'bg-amber-300' : 'bg-emerald-600'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <span className="text-[11px] font-bold text-slate-500 tabular-nums">
          {memberId}
        </span>
      </div>

      {/* Tactile Digital Card Surface */}
      <div
        className={`relative overflow-hidden rounded-2xl border transition-all duration-300 ${cardSurfaceClass} ${
          compact ? 'p-4' : 'p-4 sm:p-5'
        }`}
      >
        {/* Subtle metallic / shimmer accent line for Platinum & Gold */}
        {selectedTab === 'platinum' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400/90 to-transparent"
          />
        )}

        {/* Top Row: Brand mark + Tier + Days Remaining */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl font-display text-sm font-black shadow-xs ${
                selectedTab === 'platinum'
                  ? 'border border-amber-400/40 bg-emerald-900/90 text-amber-300'
                  : selectedTab === 'gold'
                    ? 'bg-[#141A15] text-amber-300'
                    : 'bg-[#2E6F40] text-white'
              }`}
            >
              {selectedTab === 'platinum' ? (
                <Crown className="h-4.5 w-4.5" aria-hidden="true" />
              ) : selectedTab === 'gold' ? (
                <Award className="h-4.5 w-4.5" aria-hidden="true" />
              ) : (
                'SM'
              )}
            </div>
            <div>
              <p
                className={`text-[10px] font-extrabold tracking-[0.14em] uppercase ${
                  selectedTab === 'platinum'
                    ? 'text-amber-300/90'
                    : selectedTab === 'gold'
                      ? 'text-[#141A15]/75'
                      : 'text-[#2E6F40]'
                }`}
              >
                {c.brand}
              </p>
              <h3 className="font-display text-base font-black tracking-tight sm:text-lg">
                {selectedTab === 'platinum'
                  ? c.platinum
                  : selectedTab === 'gold'
                    ? c.gold
                    : c.silver}
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {status.isFoundingMember && (
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-extrabold ${
                  selectedTab === 'platinum'
                    ? 'bg-amber-400/20 text-amber-200 border border-amber-300/40'
                    : 'bg-[#141A15] text-amber-300'
                }`}
              >
                <CrownVipSvg className="h-3 w-3" />
                {c.foundingBadge}
              </span>
            )}
            <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-extrabold ${subtleBadgeClass}`}>
              {isViewingActive ? c.currentTier : c.previewTier}
            </span>
          </div>
        </div>

        {/* Member Identity Row */}
        <div className="mt-3.5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="font-display text-sm font-extrabold tracking-tight sm:text-base">
              {memberName}
            </p>
            <p
              className={`text-[11px] font-semibold tabular-nums ${
                selectedTab === 'platinum'
                  ? 'text-emerald-200/80'
                  : selectedTab === 'gold'
                    ? 'text-[#141A15]/75'
                    : 'text-slate-500'
              }`}
            >
              {c.memberId}: <span className="font-extrabold">{memberId}</span>
            </p>
          </div>

          <div className="text-end">
            {isViewingActive && status.daysRemaining !== null ? (
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-extrabold tabular-nums ${perkChipClass}`}
              >
                {status.daysRemaining} {c.daysLeft}
              </span>
            ) : isViewingActive && status.tier === 'silver' && status.inSilverIntroWindow ? (
              <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-extrabold tabular-nums ${perkChipClass}`}>
                {c.introWindow} ({status.silverIntroDaysRemaining}d)
              </span>
            ) : (
              <span className={`inline-flex items-center rounded-lg px-2 py-1 text-[11px] font-extrabold tabular-nums ${perkChipClass}`}>
                {selectedTab === 'gold'
                  ? `${formatIqd(cfg.goldPriceIqd, language)} / 30d`
                  : selectedTab === 'platinum'
                    ? `${formatIqd(cfg.platinumPriceIqd, language)} / yr`
                    : c.freeForever}
              </span>
            )}
          </div>
        </div>

        {/* Flex Overdue Pause Banner */}
        {status.freeDeliveryPausedByFlexOverdue && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-950/80 px-3 py-2 text-[11px] font-bold text-rose-100">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>{c.overduePause}</span>
          </div>
        )}

        {/* Active Perks Grid */}
        <div className="mt-3.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {viewedPerks.map((perk) => {
            const Icon = perk.icon;
            return (
              <div
                key={perk.label}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${perkChipClass}`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
                <span className="truncate">{perk.label}</span>
              </div>
            );
          })}
        </div>

        {/* Dynamic Spend Auto-Unlock Progress Bar */}
        <div
          className={`mt-3.5 rounded-xl p-2.5 ${
            selectedTab === 'platinum'
              ? 'bg-white/8 border border-white/10'
              : selectedTab === 'gold'
                ? 'bg-[#141A15]/10 border border-[#141A15]/15'
                : 'bg-slate-900/[0.04] border border-slate-200/80'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
            <span className="leading-snug">{progressInfo.label}</span>
            <span className="shrink-0 font-extrabold tabular-nums">
              {progressInfo.pct}%
            </span>
          </div>
          <div
            className={`mt-1.5 h-2 w-full overflow-hidden rounded-full ${
              selectedTab === 'platinum'
                ? 'bg-white/15'
                : selectedTab === 'gold'
                  ? 'bg-[#141A15]/20'
                  : 'bg-slate-200'
            }`}
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                selectedTab === 'platinum'
                  ? 'bg-gradient-to-r from-amber-400 to-emerald-400'
                  : selectedTab === 'gold'
                    ? 'bg-[#141A15]'
                    : 'bg-[#2E6F40]'
              }`}
              style={{ width: `${Math.max(4, progressInfo.pct)}%` }}
            />
          </div>
        </div>

        {/* Upgrade CTAs / Platinum Concierge */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          {/* Gold Upgrade Controls */}
          {selectedTab === 'gold' && canUpgradeGold && (
            <>
              {pendingUpgradeTier === 'gold' ? (
                <div className="flex flex-1 items-center justify-between gap-2 rounded-xl bg-[#141A15] px-3 py-2 text-xs font-extrabold text-amber-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="h-4 w-4" aria-hidden="true" />
                    {c.addedToCod}
                  </span>
                  {onClearPendingUpgrade && (
                    <button
                      type="button"
                      onClick={onClearPendingUpgrade}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-0.5 text-[11px] text-white hover:bg-white/25"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      {c.removeUpgrade}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {onAttachUpgradeToCart && (
                    <button
                      type="button"
                      data-testid="club-upgrade-gold-cod-btn"
                      onClick={() => onAttachUpgradeToCart('gold')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#141A15] px-3 py-2 text-xs font-extrabold text-amber-300 shadow-xs transition hover:bg-slate-900 active:scale-[0.99]"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {c.upgradeGoldCta.replace(
                          '{price}',
                          formatIqd(cfg.goldPriceIqd, language)
                        )}
                      </span>
                    </button>
                  )}
                  <a
                    href={whatsappGoldUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="club-upgrade-gold-wa-link"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#141A15]/25 bg-white/85 px-3 py-2 text-xs font-extrabold text-[#141A15] transition hover:bg-white"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-[#2E6F40]" aria-hidden="true" />
                    <span>{c.whatsappUpgrade}</span>
                  </a>
                </>
              )}
            </>
          )}

          {/* Platinum Upgrade OR Platinum Concierge */}
          {selectedTab === 'platinum' && canUpgradePlatinum && (
            <>
              {pendingUpgradeTier === 'platinum' ? (
                <div className="flex flex-1 items-center justify-between gap-2 rounded-xl border border-amber-300/40 bg-amber-400/20 px-3 py-2 text-xs font-extrabold text-amber-200">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="h-4 w-4" aria-hidden="true" />
                    {c.addedToCod}
                  </span>
                  {onClearPendingUpgrade && (
                    <button
                      type="button"
                      onClick={onClearPendingUpgrade}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-0.5 text-[11px] text-white hover:bg-white/25"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      {c.removeUpgrade}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {onAttachUpgradeToCart && (
                    <button
                      type="button"
                      data-testid="club-upgrade-platinum-cod-btn"
                      onClick={() => onAttachUpgradeToCart('platinum')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-[#141A15] shadow-xs transition hover:bg-amber-300 active:scale-[0.99]"
                    >
                      <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {c.upgradePlatinumCta.replace(
                          '{price}',
                          formatIqd(cfg.platinumPriceIqd, language)
                        )}
                      </span>
                    </button>
                  )}
                  <a
                    href={whatsappPlatinumUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="club-upgrade-platinum-wa-link"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-white/15"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <span>{c.whatsappUpgrade}</span>
                  </a>
                </>
              )}
            </>
          )}

          {/* Quick Gold CTA when viewing Silver */}
          {selectedTab === 'silver' && canUpgradeGold && onAttachUpgradeToCart && (
            <button
              type="button"
              onClick={() => setSelectedTab('gold')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E6F40] px-3 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-800"
            >
              <Award className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>
                {c.upgradeGoldCta.replace(
                  '{price}',
                  formatIqd(cfg.goldPriceIqd, language)
                )}
              </span>
            </button>
          )}

          {/* Priority WhatsApp Concierge for Platinum Members */}
          {(status.tier === 'platinum' || selectedTab === 'platinum') &&
            status.tier === 'platinum' && (
              <a
                href={conciergeUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="platinum-concierge-btn"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-[#141A15] shadow-xs transition hover:bg-amber-300"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>{c.conciergeCta}</span>
              </a>
            )}
        </div>
      </div>
    </section>
  );
}
