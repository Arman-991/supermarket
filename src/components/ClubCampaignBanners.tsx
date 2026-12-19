import { Award, CalendarClock, CheckCircle2 } from 'lucide-react';
import { CrownVipSvg } from './icons/BrandIcons';
import { formatIqd } from '../i18n/format';
import type { ClubSettingsConfig, Language, UserProfile } from '../types/grocery';
import {
  DEFAULT_CLUB_CONFIG,
  getFounding500SpotsRemaining,
  isSalaryWeekCampaignActive,
} from '../utils/clubEngine';

interface ClubCampaignBannersProps {
  language: Language;
  profile: UserProfile | null;
  clubConfig?: ClubSettingsConfig;
  cartSubtotalIqd?: number;
  onStartOnboarding?: () => void;
  onOpenCart?: () => void;
}

const COPY = {
  en: {
    foundingTitle: 'Founding 500 Club',
    foundingSubtitle: 'Join now & get 30-Day FREE Gold Card + {bonus} Cash Bank!',
    spotsLeft: '{left} / {total} Spots Left',
    foundingCta: 'Claim Spot',
    foundingActiveMember: 'Founding 500 Member — 30-Day Gold + {bonus} Unlocked',
    salaryTitle: 'Salary-Week Bulk Bonus',
    salarySubtitle: 'Pantry order ≥ {min} unlocks +{bonus} Cash Bank + 30-Day Free Gold!',
    salaryActiveWindow: 'Days {start}–{end}',
    salaryRemaining: 'Add {amount} more to unlock +{bonus} Cash Bank + Free Gold',
    salaryUnlocked: 'Unlocked! Delivered order earns +{bonus} Cash Bank + 30-Day Gold',
    viewBasket: 'View Basket',
  },
  ku: {
    foundingTitle: 'کلەبی دامەزرێنەرانی ٥٠٠',
    foundingSubtitle: 'بەشداربە و کارتی زێڕینی ٣٠ ڕۆژە + {bonus} بانکی کاش وەربگرە!',
    spotsLeft: '{left} / {total} شوێن ماوە',
    foundingCta: 'شوێنەکەت بگرە',
    foundingActiveMember: 'ئەندامی دامەزرێنەرانی ٥٠٠ — زێڕینی ٣٠ ڕۆژە + {bonus} چالاکە',
    salaryTitle: 'بۆنەسی حەفتەی مووچە',
    salarySubtitle: 'داواکاری ≥ {min} دەبێتە هۆی +{bonus} بانکی کاش + زێڕینی ٣٠ ڕۆژە!',
    salaryActiveWindow: 'ڕۆژانی {start}–{end}',
    salaryRemaining: '{amount}ی تر زیاد بکە بۆ +{bonus} بانکی کاش + زێڕینی بێبەرامبەر',
    salaryUnlocked: 'کرایەوە! لە کاتی گەیاندندا +{bonus} بانکی کاش + زێڕینی ٣٠ ڕۆژە وەردەگریت',
    viewBasket: 'سەبەتە ببینە',
  },
  ar: {
    foundingTitle: 'نادي المؤسسين 500',
    foundingSubtitle: 'سجّل الآن واحصل على البطاقة الذهبية 30 يوماً + {bonus} كاش بنك!',
    spotsLeft: 'متبقي {left} / {total} مقعد',
    foundingCta: 'احجز مقعدك',
    foundingActiveMember: 'عضو نادي المؤسسين 500 — الذهبية 30 يوماً + {bonus} مفعّلة',
    salaryTitle: 'مكافأة أسبوع الراتب للتموين',
    salarySubtitle: 'طلب تموين ≥ {min} يمنحك +{bonus} كاش بنك + ذهبية 30 يوماً مجاناً!',
    salaryActiveWindow: 'أيام {start}–{end}',
    salaryRemaining: 'أضف {amount} إضافية لفتح +{bonus} كاش بنك + ذهبية مجاناً',
    salaryUnlocked: 'مبروك! عند التسليم ستحصل على +{bonus} كاش بنك + ذهبية 30 يوماً',
    viewBasket: 'عرض السلة',
  },
} as const;

export function ClubCampaignBanners({
  language,
  profile,
  clubConfig,
  cartSubtotalIqd = 0,
  onStartOnboarding,
  onOpenCart,
}: ClubCampaignBannersProps) {
  const cfg = clubConfig ?? DEFAULT_CLUB_CONFIG;
  const c = COPY[language] ?? COPY.ku;

  const spotsLeft = getFounding500SpotsRemaining(cfg);
  const showFoundingBanner =
    cfg.enabled && cfg.founding500Enabled && (spotsLeft > 0 || Boolean(profile?.isFoundingMember));
  const showSalaryBanner = cfg.enabled && isSalaryWeekCampaignActive(cfg);

  if (!showFoundingBanner && !showSalaryBanner) return null;

  const salaryRemaining = Math.max(0, cfg.salaryWeekMinOrderIqd - cartSubtotalIqd);
  const salaryProgressPct =
    cfg.salaryWeekMinOrderIqd > 0
      ? Math.min(100, Math.round((cartSubtotalIqd / cfg.salaryWeekMinOrderIqd) * 100))
      : 100;
  const salaryUnlocked = cartSubtotalIqd >= cfg.salaryWeekMinOrderIqd;

  return (
    <div className="space-y-2.5" data-testid="club-campaign-banners">
      {/* Founding 500 Club Banner */}
      {showFoundingBanner && (
        profile?.isFoundingMember ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300/70 bg-gradient-to-r from-amber-50 via-amber-100/70 to-emerald-50 px-3.5 py-2.5 text-xs font-extrabold text-slate-900">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                {c.foundingActiveMember.replace(
                  '{bonus}',
                  formatIqd(cfg.founding500BonusIqd, language)
                )}
              </span>
            </div>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          </div>
        ) : (
          <div
            data-testid="founding-500-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-gradient-to-r from-[#064E3B] via-[#065F46] to-[#0F172A] px-4 py-3 text-white shadow-xs"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-black text-[#141A15] uppercase">
                  <CrownVipSvg className="h-3 w-3" />
                  {c.foundingTitle}
                </span>
                <span className="rounded-md border border-amber-300/40 bg-white/10 px-2 py-0.5 text-[11px] font-extrabold text-amber-200 tabular-nums">
                  {c.spotsLeft
                    .replace('{left}', String(spotsLeft))
                    .replace('{total}', String(cfg.founding500TotalSpots))}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-bold text-emerald-50 sm:text-sm">
                {c.foundingSubtitle.replace(
                  '{bonus}',
                  formatIqd(cfg.founding500BonusIqd, language)
                )}
              </p>
            </div>

            {onStartOnboarding && !profile?.onboardingCompleted && (
              <button
                type="button"
                onClick={onStartOnboarding}
                className="shrink-0 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-black text-[#141A15] shadow-xs transition hover:bg-amber-300"
              >
                {c.foundingCta}
              </button>
            )}
          </div>
        )
      )}

      {/* Salary-Week Bulk Bonus Banner (25th - 5th) */}
      {showSalaryBanner && (
        <div
          data-testid="salary-week-banner"
          className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-amber-50/70 px-4 py-3 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#15803D] text-white">
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h4 className="font-display text-xs font-black text-slate-900 sm:text-sm">
                    {c.salaryTitle}
                  </h4>
                  <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900 tabular-nums">
                    {c.salaryActiveWindow
                      .replace('{start}', String(cfg.salaryWeekStartDay))
                      .replace('{end}', String(cfg.salaryWeekEndDay))}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-slate-600">
                  {c.salarySubtitle
                    .replace('{min}', formatIqd(cfg.salaryWeekMinOrderIqd, language))
                    .replace('{bonus}', formatIqd(cfg.salaryWeekBonusIqd, language))}
                </p>
              </div>
            </div>

            {cartSubtotalIqd > 0 && onOpenCart && (
              <button
                type="button"
                onClick={onOpenCart}
                className="shrink-0 rounded-lg bg-[#15803D] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-800"
              >
                {c.viewBasket}
              </button>
            )}
          </div>

          {cartSubtotalIqd > 0 && (
            <div className="mt-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span className={salaryUnlocked ? 'text-emerald-700' : 'text-slate-700'}>
                  {salaryUnlocked
                    ? c.salaryUnlocked.replace(
                        '{bonus}',
                        formatIqd(cfg.salaryWeekBonusIqd, language)
                      )
                    : c.salaryRemaining
                        .replace('{amount}', formatIqd(salaryRemaining, language))
                        .replace('{bonus}', formatIqd(cfg.salaryWeekBonusIqd, language))}
                </span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {salaryProgressPct}%
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    salaryUnlocked ? 'bg-[#15803D]' : 'bg-amber-500'
                  }`}
                  style={{ width: `${Math.max(4, salaryProgressPct)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
