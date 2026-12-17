import type { FunnelEventName, FunnelEventRecord, OrderRecord } from '../types/grocery';

export const FUNNEL_EVENT_NAMES: readonly FunnelEventName[] = [
  'app_open',
  'onboarding_completed',
  'product_viewed',
  'deal_250_unlocked',
  'add_to_cart',
  'checkout_started',
  'bnpl_selected',
  'referral_applied',
  'order_placed',
  'order_delivered_paid',
  'order_cancelled',
  'story_claim_submitted',
] as const;

export function isValidFunnelEventName(value: string): value is FunnelEventName {
  return (FUNNEL_EVENT_NAMES as readonly string[]).includes(value);
}

export interface FunnelStageMetric {
  key: 'visited' | 'onboarded' | 'carted' | 'ordered' | 'delivered';
  count: number;
  pctOfVisited: number;
  stepConversionPct: number;
  dropOffPct: number;
}

export interface ConversionFunnelMetrics {
  stages: FunnelStageMetric[];
  overallConversionPct: number;
  secondaryCounts: {
    productViewed: number;
    deal250Unlocked: number;
    bnplSelected: number;
    referralApplied: number;
    orderCancelled: number;
    storyClaimSubmitted: number;
  };
  hasTrackedEvents: boolean;
}

function pct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.min(100, Math.round((numerator / denominator) * 1000) / 10);
}

export function computeConversionFunnelMetrics(
  events: FunnelEventRecord[],
  orders: OrderRecord[] = [],
  lookbackDays = 30,
  nowMs = Date.now()
): ConversionFunnelMetrics {
  const cutoffMs = nowMs - Math.max(1, lookbackDays) * 24 * 60 * 60 * 1000;
  const recentEvents = events.filter((e) => (e.createdAtMs || 0) >= cutoffMs);
  const recentOrders = orders.filter((o) => (o.createdAtMs || 0) >= cutoffMs);

  const sessionSetByEvent = new Map<FunnelEventName, Set<string>>();
  for (const name of FUNNEL_EVENT_NAMES) {
    sessionSetByEvent.set(name, new Set<string>());
  }

  for (const evt of recentEvents) {
    const key = evt.sessionId || evt.uid || evt.id;
    sessionSetByEvent.get(evt.eventName)?.add(key);
  }

  const countSessions = (name: FunnelEventName) => sessionSetByEvent.get(name)?.size ?? 0;

  const cartSessionSet = new Set<string>([
    ...(sessionSetByEvent.get('add_to_cart') ?? []),
    ...(sessionSetByEvent.get('checkout_started') ?? []),
  ]);

  const rawVisited = countSessions('app_open');
  const rawOnboarded = countSessions('onboarding_completed');
  const rawCarted = cartSessionSet.size;
  const rawOrdered = Math.max(
    countSessions('order_placed'),
    recentOrders.filter((o) => o.status !== 'Fake').length
  );
  const rawDelivered = Math.max(
    countSessions('order_delivered_paid'),
    recentOrders.filter((o) => o.status === 'Delivered').length
  );

  // Maintain monotonic upper bounds when fallback orders exist prior to full funnel event history
  const delivered = rawDelivered;
  const ordered = Math.max(rawOrdered, delivered);
  const carted = Math.max(rawCarted, ordered);
  const onboarded = Math.max(rawOnboarded, Math.min(carted, rawOnboarded || ordered));
  const visited = Math.max(rawVisited, onboarded, carted, ordered);

  const steps: Array<{ key: FunnelStageMetric['key']; count: number }> = [
    { key: 'visited', count: visited },
    { key: 'onboarded', count: onboarded },
    { key: 'carted', count: carted },
    { key: 'ordered', count: ordered },
    { key: 'delivered', count: delivered },
  ];

  const stages: FunnelStageMetric[] = steps.map((step, idx) => {
    const prevCount = idx === 0 ? step.count : steps[idx - 1].count;
    const stepConversionPct = idx === 0 ? (step.count > 0 ? 100 : 0) : pct(step.count, prevCount);
    const dropOffPct =
      idx === 0 || prevCount <= 0
        ? 0
        : Math.max(0, Math.round((100 - stepConversionPct) * 10) / 10);
    return {
      key: step.key,
      count: step.count,
      pctOfVisited: pct(step.count, visited),
      stepConversionPct,
      dropOffPct,
    };
  });

  return {
    stages,
    overallConversionPct: pct(delivered, visited),
    secondaryCounts: {
      productViewed: recentEvents.filter((e) => e.eventName === 'product_viewed').length,
      deal250Unlocked: countSessions('deal_250_unlocked'),
      bnplSelected: countSessions('bnpl_selected'),
      referralApplied: countSessions('referral_applied'),
      orderCancelled: Math.max(
        countSessions('order_cancelled'),
        recentOrders.filter((o) => o.status === 'Cancelled' || o.status === 'Fake').length
      ),
      storyClaimSubmitted: countSessions('story_claim_submitted'),
    },
    hasTrackedEvents: recentEvents.length > 0,
  };
}
