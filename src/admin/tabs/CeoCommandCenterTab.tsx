import { useMemo } from 'react';
import {
  AlertTriangle,
  Award,
  BellRing,
  Briefcase,
  ChevronRight,
  CreditCard,
  MapPin,
  Megaphone,
  Package,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type {
  AdminTabId,
  ClubSettingsConfig,
  FlexSettingsConfig,
  FunnelEventRecord,
  Language,
  OrderRecord,
  PartnerActionRequest,
  PartnerPayoutRecord,
  PartnerRecord,
  PartnerSaleRecord,
  Product,
  PromoCodeRecord,
  StoryClaimRecord,
  UserProfile,
} from '../../types/grocery';
import {
  computeCeoActionAlerts,
  computeErbilZoneDemand,
  computeInvestorVaultSummary,
  computeMembershipMix,
  computeTodayVs7DayMetrics,
  type CeoAlertId,
} from '../../utils/ceoAnalyticsEngine';
import { computeFlexAdminKpis } from '../../utils/flexBnpl';
import { computeConversionFunnelMetrics } from '../../utils/funnelEngine';
import { formatIqd } from '../../i18n/format';
import { computePromoCodeAnalytics } from '../../utils/viralGrowthEngine';

export interface CeoCommandCenterTabProps {
  language: Language;
  orders: OrderRecord[];
  products: Product[];
  users: UserProfile[];
  partners: PartnerRecord[];
  partnerSales: PartnerSaleRecord[];
  partnerPayouts: PartnerPayoutRecord[];
  partnerRequests: PartnerActionRequest[];
  flexConfig: FlexSettingsConfig;
  clubConfig: ClubSettingsConfig;
  promoCodes: PromoCodeRecord[];
  storyClaims: StoryClaimRecord[];
  funnelEvents: FunnelEventRecord[];
  loading: boolean;
  onNavigateTab: (tabId: AdminTabId) => void;
  onRefresh: () => Promise<void> | void;
}

const CEO_COPY = {
  en: {
    heading: 'CEO Command Center',
    subheading: 'Live Erbil operations, 7-day GMV, conversion funnel & growth telemetry.',
    refresh: 'Refresh Live Data',
    alertsHeading: 'Action Alerts Row',
    allClear: 'All clear',
    actionRequired: 'Review now',
    alerts: {
      unverified_first_orders: 'Unverified First Orders',
      pending_story_claims: 'Pending Story Claims',
      flex_day25_reminders: 'Flex Day 25+ Reminders',
      investor_restock: 'Investor Low-Stock / Restock',
      investor_daily_reports: 'Daily Investor Reports Unsent',
    } satisfies Record<CeoAlertId, string>,
    todayGmv: "Today's Gross GMV",
    todayDeliveredGmv: "Today's Delivered Paid GMV",
    sevenDayGmv: '7-Day Gross / Paid GMV',
    failedCodRate: 'Failed / Cancelled COD Rate',
    vsYesterday: 'vs yesterday',
    ordersCount: 'orders',
    deliveredLabel: 'delivered',
    chartTitle: 'Today vs. 7-Day Revenue & Orders',
    grossLegend: 'Gross GMV (Placed)',
    paidLegend: 'Delivered Paid GMV',
    funnelTitle: '5-Stage Conversion Funnel (30d)',
    funnelOverall: 'Visit-to-Delivered Conversion',
    funnelStages: {
      visited: 'Visited',
      onboarded: 'Onboarded',
      carted: 'Carted',
      ordered: 'Ordered',
      delivered: 'Delivered',
    },
    dropOff: 'drop-off',
    featureSignals: 'Feature Signals (30d)',
    deal250: '250 IQD Deals',
    bnplUsed: 'Flex 70/30 Picks',
    refApplied: 'Referrals Applied',
    storiesSent: 'Story Claims',
    membershipTitle: 'SupperMart Club Membership Mix',
    silverLabel: 'Silver',
    goldLabel: 'Gold',
    platinumLabel: 'Platinum',
    foundingRemaining: 'Founding 500 Spots Left',
    ofTotal: 'of',
    flexTitle: 'Flex 70/30 Receivables Health',
    flexReceivables: 'Active Receivables',
    flexOverdue: 'Overdue Debt',
    flexOnTimeRate: 'On-Time Repayment Rate',
    flexDebtors: 'active debtors',
    vaultTitle: 'Investor & FBA Vault Split',
    externalShelfValue: 'External Partner Shelf Value',
    suppermartSkus: 'SupperMart SKUs',
    partnerSkus: 'Partner / Investor SKUs',
    pendingPayouts: 'Pending Partner Payouts',
    zoneTitle: 'Erbil 4-Zone Dark-Store Demand',
    channelsTitle: 'Top Marketing & Influencer Channels',
    noChannels: 'No influencer or promo code orders attributed yet.',
    uses: 'uses',
    openTab: 'Open',
  },
  ku: {
    heading: 'ناوەندی سەرکردایەتی CEO',
    subheading: 'فرۆشی ڕاستەوخۆی هەولێر، داهاتی ٧ ڕۆژە، فەنەلی گۆڕین و تەندروستی گەشە.',
    refresh: 'نوێکردنەوەی داتا',
    alertsHeading: 'ئاگادارکردنەوە پێویستەکان',
    allClear: 'هەمووی ئاساییە',
    actionRequired: 'پشکنین',
    alerts: {
      unverified_first_orders: 'داواکاری یەکەمی پشتڕاستنەکراو',
      pending_story_claims: 'داواکاری ستۆری چاوەڕوانکراو',
      flex_day25_reminders: 'بیرهێنانەوەی فلێکس ڕۆژی ٢٥+',
      investor_restock: 'کەمی کاڵای وەبەرهێنەران / داواکاری',
      investor_daily_reports: 'ڕاپۆرتی ڕۆژانەی نەنێردراو',
    } satisfies Record<CeoAlertId, string>,
    todayGmv: 'کۆی GMVی ئەمڕۆ',
    todayDeliveredGmv: 'داهاتی گەیەندراو و وەرگیراوی ئەمڕۆ',
    sevenDayGmv: 'کۆی ٧ ڕۆژ (دانراو / وەرگیراو)',
    failedCodRate: 'ڕێژەی هەڵوەشاوە / ساختەی COD',
    vsYesterday: 'بەراورد بە دوێنێ',
    ordersCount: 'داواکاری',
    deliveredLabel: 'گەیەندراو',
    chartTitle: 'داهات و داواکاری ئەمڕۆ بەرامبەر ٧ ڕۆژ',
    grossLegend: 'کۆی دانراو (Gross)',
    paidLegend: 'گەیەندراو و وەرگیراو (Paid)',
    funnelTitle: 'فەنەلی گۆڕینی ٥ قۆناغی (٣٠ ڕۆژ)',
    funnelOverall: 'ڕێژەی گۆڕینی سەردان بۆ گەیاندن',
    funnelStages: {
      visited: 'سەردان',
      onboarded: 'تۆماربوون',
      carted: 'سەبەتە',
      ordered: 'داواکاری',
      delivered: 'گەیەندرا',
    },
    dropOff: 'کەمبوونەوە',
    featureSignals: 'ئاماژەی تایبەتمەندییەکان (٣٠ ڕۆژ)',
    deal250: 'ئۆفەری ٢٥٠ دینار',
    bnplUsed: 'هەڵبژاردنی فلێکس',
    refApplied: 'کۆدی بانگهێشت',
    storiesSent: 'ستۆری نێردراو',
    membershipTitle: 'دابەشبوونی ئەندامێتی SupperMart Club',
    silverLabel: 'سلڤەر',
    goldLabel: 'گۆڵد',
    platinumLabel: 'پلاتینیۆم',
    foundingRemaining: 'جێگای ماوە لە دامەزرێنەرانی ٥٠٠',
    ofTotal: 'لە',
    flexTitle: 'تەندروستی قەرزی فلێکس 70/30',
    flexReceivables: 'کۆی قەرزی چالاک',
    flexOverdue: 'قەرزی دواکەوتوو',
    flexOnTimeRate: 'ڕێژەی گەڕانەوە لە کاتی خۆیدا',
    flexDebtors: 'کڕیاری قەرزدار',
    vaultTitle: 'دابەشبوونی کاڵای وەبەرهێنەران و FBA',
    externalShelfValue: 'بەهای کاڵای دەرەکی سەر ڕەفە',
    suppermartSkus: 'کاڵاکانی SupperMart',
    partnerSkus: 'کاڵای هاوبەش و وەبەرهێنەران',
    pendingPayouts: 'پارەدانی چاوەڕوانکراو',
    zoneTitle: 'خواستی ٤ ناوچە سەرەکییەکەی هەولێر',
    channelsTitle: 'باشترین کەناڵ و کۆدەکانی ئینفلوێنسەر',
    noChannels: 'هێشتا هیچ داواکارییەک بە کۆدی پرۆمۆ تۆمار نەکراوە.',
    uses: 'بەکارهێنان',
    openTab: 'کردنەوە',
  },
  ar: {
    heading: 'مركز القيادة التنفيذي CEO',
    subheading: 'عمليات أربيل المباشرة، مبيعات 7 أيام، قمع التحويل وصحة النمو.',
    refresh: 'تحديث البيانات',
    alertsHeading: 'تنبيهات الإجراءات العاجلة',
    allClear: 'لا توجد مهام معلقة',
    actionRequired: 'مراجعة الآن',
    alerts: {
      unverified_first_orders: 'طلبات أولى غير موثقة',
      pending_story_claims: 'طلبات ستوري بانتظار المراجعة',
      flex_day25_reminders: 'تذكيرات فليكس (اليوم 25+)',
      investor_restock: 'تنبيهات مخزون المستثمرين',
      investor_daily_reports: 'تقارير المستثمرين غير المرسلة',
    } satisfies Record<CeoAlertId, string>,
    todayGmv: 'إجمالي طلبات اليوم (Gross)',
    todayDeliveredGmv: 'مبيعات اليوم المستلمة والمدفوعة',
    sevenDayGmv: 'إجمالي 7 أيام (موضوع / مدفوع)',
    failedCodRate: 'نسبة فشل / إلغاء الدفع عند الاستلام',
    vsYesterday: 'مقارنة بالأمس',
    ordersCount: 'طلب',
    deliveredLabel: 'تم توصيله',
    chartTitle: 'إيرادات وطلبات اليوم مقابل آخر 7 أيام',
    grossLegend: 'إجمالي الطلبات (Gross)',
    paidLegend: 'المستلم والمدفوع (Paid)',
    funnelTitle: 'قمع التحويل من 5 مراحل (30 يوماً)',
    funnelOverall: 'نسبة التحويل من الزيارة للتوصيل',
    funnelStages: {
      visited: 'زيارة',
      onboarded: 'تسجيل',
      carted: 'سلة',
      ordered: 'طلب',
      delivered: 'تم التوصيل',
    },
    dropOff: 'تراجع',
    featureSignals: 'مؤشرات المزايا (30 يوماً)',
    deal250: 'عروض 250 د.ع',
    bnplUsed: 'اختيار فليكس',
    refApplied: 'أكواد الدعوة',
    storiesSent: 'مطالبات الستوري',
    membershipTitle: 'توزيع عضويات SupperMart Club',
    silverLabel: 'فضي',
    goldLabel: 'ذهبي',
    platinumLabel: 'بلاتيني',
    foundingRemaining: 'المقاعد المتبقية في المؤسسين 500',
    ofTotal: 'من',
    flexTitle: 'صحة مستحقات فليكس 70/30',
    flexReceivables: 'المستحقات النشطة',
    flexOverdue: 'المبالغ المتأخرة',
    flexOnTimeRate: 'نسبة السداد في الموعد',
    flexDebtors: 'عميل نشط',
    vaultTitle: 'مخزون المستثمرين وشركاء FBA',
    externalShelfValue: 'قيمة بضاعة الشركاء على الرف',
    suppermartSkus: 'منتجات SupperMart',
    partnerSkus: 'منتجات الشركاء والمستثمرين',
    pendingPayouts: 'مستحقات الدفع المعلقة',
    zoneTitle: 'الطلب حسب تجمعات أربيل الأربعة',
    channelsTitle: 'أفضل قنوات التسويق والمؤثرين',
    noChannels: 'لا توجد طلبات مرتبطة بأكواد ترويجية بعد.',
    uses: 'استخدام',
    openTab: 'فتح',
  },
} as const;

export function CeoCommandCenterTab({
  language,
  orders,
  products,
  users,
  partners,
  partnerSales,
  partnerPayouts,
  partnerRequests,
  flexConfig,
  clubConfig,
  promoCodes,
  storyClaims,
  funnelEvents,
  loading,
  onNavigateTab,
  onRefresh,
}: CeoCommandCenterTabProps) {
  const copy = CEO_COPY[language] ?? CEO_COPY.en;
  const dir = language === 'en' ? 'ltr' : 'rtl';

  const alerts = useMemo(
    () =>
      computeCeoActionAlerts({
        orders,
        storyClaims,
        users,
        products,
        partnerRequests,
        partners,
        partnerSales,
        flexConfig,
      }),
    [orders, storyClaims, users, products, partnerRequests, partners, partnerSales, flexConfig]
  );

  const gmvMetrics = useMemo(() => computeTodayVs7DayMetrics(orders), [orders]);
  const funnel = useMemo(
    () => computeConversionFunnelMetrics(funnelEvents, orders, 30),
    [funnelEvents, orders]
  );
  const membershipMix = useMemo(
    () => computeMembershipMix(users, clubConfig),
    [users, clubConfig]
  );
  const flexKpis = useMemo(
    () => computeFlexAdminKpis(users, flexConfig),
    [users, flexConfig]
  );
  const vaultSummary = useMemo(
    () => computeInvestorVaultSummary(products, partners, partnerSales, partnerPayouts),
    [products, partners, partnerSales, partnerPayouts]
  );
  const erbilZones = useMemo(() => computeErbilZoneDemand(orders), [orders]);
  const topChannels = useMemo(
    () => computePromoCodeAnalytics(promoCodes, orders).slice(0, 5),
    [promoCodes, orders]
  );

  const maxChartGmv = useMemo(
    () =>
      Math.max(
        1,
        ...gmvMetrics.series.map((d) => Math.max(d.grossGmvIqd, d.deliveredPaidGmvIqd))
      ),
    [gmvMetrics.series]
  );

  const alertIcons: Record<CeoAlertId, typeof AlertTriangle> = {
    unverified_first_orders: ShieldCheck,
    pending_story_claims: Sparkles,
    flex_day25_reminders: CreditCard,
    investor_restock: Package,
    investor_daily_reports: BellRing,
  };

  return (
    <div dir={dir} data-testid="ceo-command-center" className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-[#0F172A]">
            {copy.heading}
          </h2>
          <p className="mt-0.5 text-sm text-[#475569]">{copy.subheading}</p>
        </div>

        <button
          type="button"
          data-testid="ceo-refresh-btn"
          onClick={() => void onRefresh()}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-[#0F172A] shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 text-[#15803D] ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{copy.refresh}</span>
        </button>
      </div>

      {/* 1. Action Alerts Row */}
      <section aria-labelledby="ceo-alerts-heading" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3
            id="ceo-alerts-heading"
            className="text-xs font-extrabold tracking-wider text-[#475569] uppercase"
          >
            {copy.alertsHeading}
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {alerts.map((alert) => {
            const Icon = alertIcons[alert.id];
            const hasPending = alert.count > 0;
            const toneClass =
              alert.severity === 'danger' && hasPending
                ? 'border-rose-200 bg-rose-50/70 text-rose-900'
                : hasPending
                  ? 'border-amber-200 bg-amber-50/70 text-amber-950'
                  : 'border-slate-200 bg-white text-[#0F172A]';
            const badgeClass =
              alert.severity === 'danger' && hasPending
                ? 'bg-rose-600 text-white'
                : hasPending
                  ? 'bg-[#F59E0B] text-slate-950'
                  : 'bg-emerald-100 text-[#15803D]';

            return (
              <button
                key={alert.id}
                type="button"
                data-testid={`ceo-alert-${alert.id}`}
                onClick={() => onNavigateTab(alert.targetTab)}
                className={`group flex min-h-[88px] flex-col justify-between rounded-2xl border p-4 text-start shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-sm ${toneClass}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/90 text-[#0F172A] shadow-2xs">
                    <Icon className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${badgeClass}`}
                  >
                    {alert.count}
                  </span>
                </div>

                <div className="mt-2.5 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">
                      {copy.alerts[alert.id]}
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold opacity-75">
                      {hasPending ? copy.actionRequired : copy.allClear}
                    </p>
                  </div>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 rtl:rotate-180"
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Top Executive KPI Strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-semibold text-[#475569]">{copy.todayGmv}</p>
          <p className="mt-1.5 text-2xl font-black tracking-tight text-[#0F172A] tabular-nums">
            {formatIqd(gmvMetrics.todayGrossGmvIqd, language)}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#15803D] tabular-nums">
            {gmvMetrics.todayOrders} {copy.ordersCount} ·{' '}
            {gmvMetrics.vsYesterdayPct >= 0 ? '+' : ''}
            {gmvMetrics.vsYesterdayPct}% {copy.vsYesterday}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-semibold text-[#475569]">
            {copy.todayDeliveredGmv}
          </p>
          <p className="mt-1.5 text-2xl font-black tracking-tight text-[#15803D] tabular-nums">
            {formatIqd(gmvMetrics.todayDeliveredGmvIqd, language)}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#475569] tabular-nums">
            {gmvMetrics.todayDeliveredOrders} {copy.deliveredLabel}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-semibold text-[#475569]">{copy.sevenDayGmv}</p>
          <p className="mt-1.5 text-2xl font-black tracking-tight text-[#0F172A] tabular-nums">
            {formatIqd(gmvMetrics.sevenDayGrossGmvIqd, language)}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#16A34A] tabular-nums">
            {formatIqd(gmvMetrics.sevenDayDeliveredGmvIqd, language)} {copy.deliveredLabel} ({gmvMetrics.sevenDayDeliveredOrders}/{gmvMetrics.sevenDayOrders})
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-semibold text-[#475569]">
            {copy.failedCodRate}
          </p>
          <p
            className={`mt-1.5 text-2xl font-black tracking-tight tabular-nums ${
              gmvMetrics.sevenDayFailedCodRatePct > 10
                ? 'text-rose-700'
                : 'text-[#0F172A]'
            }`}
          >
            {gmvMetrics.sevenDayFailedCodRatePct}%
          </p>
          <p className="mt-1 text-xs font-semibold text-[#475569] tabular-nums">
            {gmvMetrics.sevenDayCancelledOrFakeCount} / {gmvMetrics.sevenDayOrders} {copy.ordersCount}
          </p>
        </div>
      </section>

      {/* 3. Today vs 7-Day Revenue Chart + 5-Stage Conversion Funnel */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Dual Bar SVG Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                {copy.chartTitle}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-300" aria-hidden="true" />
                {copy.grossLegend}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#15803D]" aria-hidden="true" />
                {copy.paidLegend}
              </span>
            </div>
          </div>

          <div className="mt-5">
            <svg
              viewBox="0 0 560 200"
              role="img"
              aria-label={copy.chartTitle}
              className="h-52 w-full overflow-visible"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = 165 - ratio * 140;
                return (
                  <line
                    key={ratio}
                    x1={0}
                    y1={y}
                    x2={560}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray="3 3"
                    strokeWidth={1}
                  />
                );
              })}

              {gmvMetrics.series.map((day, idx) => {
                const groupWidth = 560 / 7;
                const centerX = idx * groupWidth + groupWidth / 2;
                const grossH = Math.max(4, (day.grossGmvIqd / maxChartGmv) * 140);
                const paidH = Math.max(
                  day.deliveredPaidGmvIqd > 0 ? 4 : 0,
                  (day.deliveredPaidGmvIqd / maxChartGmv) * 140
                );

                return (
                  <g key={day.dateKey}>
                    <rect
                      x={centerX - 18}
                      y={165 - grossH}
                      width={16}
                      height={grossH}
                      rx={4}
                      fill="#CBD5E1"
                    />
                    <rect
                      x={centerX + 2}
                      y={165 - paidH}
                      width={16}
                      height={paidH}
                      rx={4}
                      fill={idx === gmvMetrics.series.length - 1 ? '#15803D' : '#16A34A'}
                    />
                    <text
                      x={centerX}
                      y={184}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={idx === gmvMetrics.series.length - 1 ? '800' : '600'}
                      fill="#475569"
                    >
                      {day.label}
                    </text>
                    <text
                      x={centerX}
                      y={197}
                      textAnchor="middle"
                      fontSize={10}
                      fill="#64748B"
                    >
                      {day.totalOrders}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* 5-Stage Conversion Funnel */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              {copy.funnelTitle}
            </h3>
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-[#15803D] tabular-nums">
              {funnel.overallConversionPct}%
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#475569]">{copy.funnelOverall}</p>

          <div className="mt-4 space-y-2.5">
            {funnel.stages.map((stage, idx) => (
              <div key={stage.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#0F172A]">
                    {copy.funnelStages[stage.key]}
                  </span>
                  <span className="font-bold text-[#475569] tabular-nums">
                    {stage.count.toLocaleString('en-US')} ({stage.pctOfVisited}%)
                    {idx > 0 && stage.dropOffPct > 0 && (
                      <span className="ms-1.5 text-[11px] font-semibold text-amber-700">
                        -{stage.dropOffPct}% {copy.dropOff}
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${
                      stage.key === 'delivered'
                        ? 'bg-[#15803D]'
                        : stage.key === 'ordered'
                          ? 'bg-[#16A34A]'
                          : 'bg-emerald-500/80'
                    }`}
                    style={{ width: `${Math.max(stage.count > 0 ? 6 : 0, stage.pctOfVisited)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-4">
            <div className="rounded-xl bg-[#F8FAFC] p-2.5">
              <p className="text-[10px] font-semibold text-[#475569]">{copy.deal250}</p>
              <p className="mt-0.5 text-sm font-black text-[#0F172A] tabular-nums">
                {funnel.secondaryCounts.deal250Unlocked}
              </p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] p-2.5">
              <p className="text-[10px] font-semibold text-[#475569]">{copy.bnplUsed}</p>
              <p className="mt-0.5 text-sm font-black text-[#0F172A] tabular-nums">
                {funnel.secondaryCounts.bnplSelected}
              </p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] p-2.5">
              <p className="text-[10px] font-semibold text-[#475569]">{copy.refApplied}</p>
              <p className="mt-0.5 text-sm font-black text-[#0F172A] tabular-nums">
                {funnel.secondaryCounts.referralApplied}
              </p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] p-2.5">
              <p className="text-[10px] font-semibold text-[#475569]">{copy.storiesSent}</p>
              <p className="mt-0.5 text-sm font-black text-[#0F172A] tabular-nums">
                {funnel.secondaryCounts.storyClaimSubmitted}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Quick-Commerce Breakdown Grid */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Card A: Membership Mix */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                {copy.membershipTitle}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('customers')}
              className="min-h-[36px] rounded-lg px-2.5 text-xs font-bold text-[#15803D] hover:bg-emerald-50"
            >
              {copy.openTab}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
              <p className="text-xs font-bold text-[#475569]">{copy.silverLabel}</p>
              <p className="mt-1 text-xl font-black text-[#0F172A] tabular-nums">
                {membershipMix.silverCount}
              </p>
              <p className="text-[11px] font-semibold text-[#475569] tabular-nums">
                {membershipMix.silverPct}%
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <p className="text-xs font-bold text-amber-900">{copy.goldLabel}</p>
              <p className="mt-1 text-xl font-black text-amber-950 tabular-nums">
                {membershipMix.goldCount}
              </p>
              <p className="text-[11px] font-semibold text-amber-800 tabular-nums">
                {membershipMix.goldPct}%
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-white">
              <p className="text-xs font-bold text-amber-300">{copy.platinumLabel}</p>
              <p className="mt-1 text-xl font-black tabular-nums">
                {membershipMix.platinumCount}
              </p>
              <p className="text-[11px] font-semibold text-slate-300 tabular-nums">
                {membershipMix.platinumPct}%
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl bg-emerald-50/80 px-3.5 py-2.5 text-xs font-bold text-[#15803D]">
            <span>{copy.foundingRemaining}</span>
            <span className="tabular-nums">
              {membershipMix.founding500Remaining} {copy.ofTotal} {membershipMix.founding500Total}
            </span>
          </div>
        </div>

        {/* Card B: Flex 70/30 Health */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                {copy.flexTitle}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('flex')}
              className="min-h-[36px] rounded-lg px-2.5 text-xs font-bold text-[#15803D] hover:bg-emerald-50"
            >
              {copy.openTab}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
              <p className="text-xs font-semibold text-[#475569]">
                {copy.flexReceivables}
              </p>
              <p className="mt-1 text-lg font-black text-[#0F172A] tabular-nums">
                {formatIqd(flexKpis.totalActiveReceivablesIqd, language)}
              </p>
              <p className="text-[11px] font-semibold text-[#475569] tabular-nums">
                {flexKpis.activeDebtorsCount} {copy.flexDebtors}
              </p>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3">
              <p className="text-xs font-semibold text-rose-800">{copy.flexOverdue}</p>
              <p className="mt-1 text-lg font-black text-rose-900 tabular-nums">
                {formatIqd(flexKpis.overdueIqd, language)}
              </p>
              <p className="text-[11px] font-semibold text-rose-700 tabular-nums">
                {flexKpis.overdueCount} {copy.flexDebtors}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
              <p className="text-xs font-semibold text-[#15803D]">
                {copy.flexOnTimeRate}
              </p>
              <p className="mt-1 text-2xl font-black text-[#15803D] tabular-nums">
                {flexKpis.onTimeRepaymentRatePct}%
              </p>
            </div>
          </div>
        </div>

        {/* Card C: Investor & FBA Vault */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                {copy.vaultTitle}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('investors')}
              className="min-h-[36px] rounded-lg px-2.5 text-xs font-bold text-[#15803D] hover:bg-emerald-50"
            >
              {copy.openTab}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
              <p className="text-xs font-semibold text-[#475569]">
                {copy.externalShelfValue}
              </p>
              <p className="mt-1 text-lg font-black text-[#0F172A] tabular-nums">
                {formatIqd(vaultSummary.externalShelfValueIqd, language)}
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <p className="text-xs font-semibold text-amber-900">
                {copy.pendingPayouts}
              </p>
              <p className="mt-1 text-lg font-black text-amber-950 tabular-nums">
                {formatIqd(vaultSummary.pendingPayoutsIqd, language)}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-[#0F172A]">
            <span>
              {copy.suppermartSkus}:{' '}
              <span className="text-[#15803D] tabular-nums">
                {vaultSummary.suppermartSkuCount}
              </span>
            </span>
            <span>
              {copy.partnerSkus}:{' '}
              <span className="text-amber-700 tabular-nums">
                {vaultSummary.partnerSkuCount}
              </span>
            </span>
          </div>
        </div>

        {/* Card D: Erbil Zone Demand + Top Marketing Channels */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                {copy.zoneTitle}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('growth')}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-bold text-[#15803D] hover:bg-emerald-50"
            >
              <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.openTab}</span>
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {erbilZones.map((zone) => {
              const zoneTitle =
                language === 'ku'
                  ? zone.nameKu
                  : language === 'ar'
                    ? zone.nameAr
                    : zone.nameEn;
              return (
                <div key={zone.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-bold text-[#0F172A]">
                      {zoneTitle}
                    </span>
                    <span className="shrink-0 font-bold text-[#475569] tabular-nums">
                      {zone.orderCount} {copy.ordersCount} ({zone.sharePct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#15803D]"
                      style={{ width: `${Math.max(zone.orderCount > 0 ? 5 : 0, zone.sharePct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3">
            <h4 className="mb-2 text-xs font-extrabold text-[#475569] uppercase">
              {copy.channelsTitle}
            </h4>
            {topChannels.length === 0 ? (
              <p className="text-xs text-[#475569]">{copy.noChannels}</p>
            ) : (
              <div className="space-y-1.5">
                {topChannels.map((row) => (
                  <div
                    key={row.promo.id}
                    className="flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span dir="ltr" className="font-extrabold text-[#0F172A]">
                        {row.promo.code}
                      </span>
                      <span className="ms-2 text-[#475569]">
                        {row.promo.ownerName}
                      </span>
                    </div>
                    <div className="shrink-0 text-end font-bold tabular-nums">
                      <span className="text-[#15803D]">
                        {formatIqd(row.deliveredRevenueIqd, language)}
                      </span>
                      <span className="ms-2 text-[11px] text-[#475569]">
                        ({row.totalUses} {copy.uses})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
