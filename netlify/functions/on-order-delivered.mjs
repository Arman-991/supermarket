import { handler as sendDeliveredPushHandler } from './send-delivered-push.mjs';

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DEFAULT_REWARD_RULES = {
  minOrderIqd: 10000,
  freeDeliveryThresholdIqd: 20000,
  bonusTierThresholdIqd: 35000,
  bonusTierCashbackIqd: 1500,
  defaultDeliveryFeeIqd: 2000,
  baseCashbackRate: 0.02,
  maxRedeemPercent: 0.2,
  cashbackExpiryDays: 45,
  streakTargetOrders: 3,
  streakWindowDays: 14,
  streakBonusIqd: 2000,
  referralBonusIqd: 1500,
  surpriseMinOrderIqd: 10000,
  surpriseExpiryDays: 7,
  maxRewardShareOfMargin: 0.25,
};

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(body),
  };
}

function toSafeNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeString(value, maxLen = 128) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

/**
 * Deterministic-capable server-side draw for Surprise Reward Scratch Card.
 * Odds: 55% => 500 IQD, 25% => 1,000 IQD, 12% => 1,500 IQD, 8% => Free Delivery voucher.
 */
export function drawServerScratchCard({ orderId, subtotalIqd, rules = DEFAULT_REWARD_RULES, nowMs = Date.now(), randomFn = Math.random }) {
  const minOrder = toSafeNumber(rules.surpriseMinOrderIqd, 10000);
  if (toSafeNumber(subtotalIqd, 0) < minOrder) {
    return null;
  }

  const roll = Math.min(0.999999, Math.max(0, Number(randomFn())));
  const expiryDays = Math.max(1, toSafeNumber(rules.surpriseExpiryDays, 7));
  const expiresAtMs = nowMs + expiryDays * 24 * 60 * 60 * 1000;
  const baseId = `sc_${sanitizeString(orderId, 48).replace(/[^a-zA-Z0-9_-]/g, '') || nowMs}`;

  if (roll < 0.55) {
    return {
      id: baseId,
      orderId: sanitizeString(orderId, 64),
      type: 'cashback',
      amountIqd: 500,
      minOrderIqd: minOrder,
      labelKu: '٥٠٠ د.ع بۆ بانکی کاش',
      labelAr: '500 د.ع رصيد كاش بنك',
      labelEn: '500 IQD Cash Bank',
      revealed: false,
      claimed: false,
      expiresAtMs,
      createdAtMs: nowMs,
    };
  }
  if (roll < 0.8) {
    return {
      id: baseId,
      orderId: sanitizeString(orderId, 64),
      type: 'cashback',
      amountIqd: 1000,
      minOrderIqd: minOrder,
      labelKu: '١٬٠٠٠ د.ع بۆ بانکی کاش',
      labelAr: '1,000 د.ع رصيد كاش بنك',
      labelEn: '1,000 IQD Cash Bank',
      revealed: false,
      claimed: false,
      expiresAtMs,
      createdAtMs: nowMs,
    };
  }
  if (roll < 0.92) {
    return {
      id: baseId,
      orderId: sanitizeString(orderId, 64),
      type: 'cashback',
      amountIqd: 1500,
      minOrderIqd: minOrder,
      labelKu: '١٬٥٠٠ د.ع بۆ بانکی کاش',
      labelAr: '1,500 د.ع رصيد كاش بنك',
      labelEn: '1,500 IQD Cash Bank',
      revealed: false,
      claimed: false,
      expiresAtMs,
      createdAtMs: nowMs,
    };
  }
  return {
    id: baseId,
    orderId: sanitizeString(orderId, 64),
    type: 'free_delivery',
    amountIqd: toSafeNumber(rules.defaultDeliveryFeeIqd, 2000),
    minOrderIqd: minOrder,
    labelKu: 'گەیاندنی بێبەرامبەر بۆ داواکاری داهاتوو',
    labelAr: 'توصيل مجاني للطلب القادم',
    labelEn: 'Free Delivery on Next Order',
    revealed: false,
    claimed: false,
    expiresAtMs,
    createdAtMs: nowMs,
  };
}

/**
 * Pure server-side settlement computation enforcing:
 * - Idempotency (cashbackCredited)
 * - Profit guardrail (totalRewards <= grossMarginIqd * maxRewardShareOfMargin)
 * - 3-order / 14-day streak reward
 * - Surprise scratch card draw
 */
export function computeServerDeliveredSettlement(input, { nowMs = Date.now(), randomFn = Math.random } = {}) {
  const rules = {
    ...DEFAULT_REWARD_RULES,
    ...(input.rules && typeof input.rules === 'object' ? input.rules : {}),
  };

  if (input.alreadyCredited === true) {
    return {
      alreadyCredited: true,
      cashbackToCreditIqd: 0,
      streakBonusIqd: 0,
      totalCreditedIqd: 0,
      nextStreakCount: Math.max(0, Math.floor(toSafeNumber(input.currentStreakCount, 0))),
      nextStreakWindowStartMs: toSafeNumber(input.streakWindowStartMs, nowMs),
      streakCompleted: false,
      scratchCard: null,
      referralReleaseIqd: 0,
      walletExpiresAtMs: nowMs + rules.cashbackExpiryDays * 24 * 60 * 60 * 1000,
      profitGuardrailApplied: false,
      grossMarginIqd: 0,
    };
  }

  const subtotalIqd = Math.max(0, Math.round(toSafeNumber(input.subtotalIqd, 0)));
  const deliveryFeeIqd = Math.max(0, Math.round(toSafeNumber(input.deliveryFeeIqd, 0)));
  const walletUsedIqd = Math.max(0, Math.round(toSafeNumber(input.walletUsedIqd, 0)));
  const requestedCashbackIqd = Math.max(
    0,
    Math.round(
      toSafeNumber(
        input.cashbackEarnedIqd,
        Math.floor((subtotalIqd * toSafeNumber(rules.baseCashbackRate, 0.02)) / 50) * 50
      )
    )
  );

  // Estimate gross margin conservatively if cost data wasn't sent (20% fallback)
  const grossMarginIqd = Math.max(
    0,
    Math.round(
      input.grossMarginIqd !== undefined && Number.isFinite(Number(input.grossMarginIqd))
        ? Number(input.grossMarginIqd)
        : subtotalIqd * 0.2
    )
  );

  const deliverySubsidyIqd =
    deliveryFeeIqd === 0 && subtotalIqd >= toSafeNumber(rules.freeDeliveryThresholdIqd, 20000)
      ? Math.max(0, toSafeNumber(rules.defaultDeliveryFeeIqd, 2000))
      : 0;

  // Profit guardrail: total rewards (cashback + delivery subsidy) <= grossMargin * 25%
  const maxRewardBudget = Math.max(
    0,
    Math.floor((grossMarginIqd * toSafeNumber(rules.maxRewardShareOfMargin, 0.25)) / 50) * 50
  );
  const availableForCashback = Math.max(0, maxRewardBudget - deliverySubsidyIqd);

  // Streak calculation (3 delivered orders in 14 days => 2,000 IQD)
  const windowMs = Math.max(1, toSafeNumber(rules.streakWindowDays, 14)) * 24 * 60 * 60 * 1000;
  const targetOrders = Math.max(1, Math.floor(toSafeNumber(rules.streakTargetOrders, 3)));
  const prevCount = Math.max(0, Math.floor(toSafeNumber(input.currentStreakCount, 0)));
  const prevStart = toSafeNumber(input.streakWindowStartMs, 0);
  const withinWindow = prevStart > 0 && nowMs - prevStart <= windowMs;

  let nextStreakCount = withinWindow ? prevCount + 1 : 1;
  let nextStreakWindowStartMs = withinWindow ? prevStart : nowMs;
  let streakCompleted = false;
  let streakBonusIqd = 0;

  if (nextStreakCount >= targetOrders) {
    streakCompleted = true;
    streakBonusIqd = Math.max(0, Math.round(toSafeNumber(rules.streakBonusIqd, 2000)));
    nextStreakCount = 0;
    nextStreakWindowStartMs = 0;
  }

  let cashbackToCreditIqd = requestedCashbackIqd;
  let profitGuardrailApplied = false;
  if (grossMarginIqd > 0 && cashbackToCreditIqd > availableForCashback) {
    // Allow at least base 250 IQD minimum reward on qualifying orders so users never feel cheated,
    // while strictly capping runaway boosts against gross margin.
    const floorCap = subtotalIqd >= rules.minOrderIqd ? Math.min(requestedCashbackIqd, 250) : 0;
    cashbackToCreditIqd = Math.max(floorCap, availableForCashback);
    profitGuardrailApplied = true;
  }

  const totalCreditedIqd = cashbackToCreditIqd + streakBonusIqd;
  const scratchCard = drawServerScratchCard({
    orderId: sanitizeString(input.orderNumber || input.orderId, 64) || 'ORDER',
    subtotalIqd,
    rules,
    nowMs,
    randomFn,
  });

  const referralReleaseIqd =
    input.hasPendingReferral === true && subtotalIqd >= rules.minOrderIqd
      ? Math.max(0, Math.round(toSafeNumber(rules.referralBonusIqd, 1500)))
      : 0;

  const walletExpiresAtMs =
    nowMs + Math.max(1, toSafeNumber(rules.cashbackExpiryDays, 45)) * 24 * 60 * 60 * 1000;

  return {
    alreadyCredited: false,
    cashbackToCreditIqd,
    streakBonusIqd,
    totalCreditedIqd,
    walletUsedIqd,
    nextStreakCount,
    nextStreakWindowStartMs,
    streakCompleted,
    scratchCard,
    referralReleaseIqd,
    walletExpiresAtMs,
    profitGuardrailApplied,
    grossMarginIqd,
  };
}

export async function handler(event) {
  const method = (event?.httpMethod || '').toUpperCase();

  if (method === 'OPTIONS') {
    return jsonResponse(200, { ok: true });
  }

  if (method === 'GET') {
    return jsonResponse(405, {
      ok: false,
      error: 'Method Not Allowed. Use POST to settle a delivered order.',
    });
  }

  if (method !== 'POST') {
    return jsonResponse(405, {
      ok: false,
      error: `Method ${method || 'UNKNOWN'} Not Allowed. Use POST.`,
    });
  }

  let body;
  try {
    body = event?.body ? JSON.parse(event.body) : {};
  } catch {
    return jsonResponse(400, {
      ok: false,
      error: 'Invalid JSON request body.',
    });
  }

  const orderId = sanitizeString(body.orderId, 64);
  const orderNumber = sanitizeString(body.orderNumber || body.orderId, 64);
  const userId = sanitizeString(body.userId, 128);
  const subscriptionId = sanitizeString(body.subscriptionId, 128);

  if (!orderId || !userId) {
    return jsonResponse(400, {
      ok: false,
      error: 'Both orderId and userId are required.',
    });
  }

  const settlement = computeServerDeliveredSettlement({
    orderId,
    orderNumber,
    subtotalIqd: body.subtotalIqd,
    deliveryFeeIqd: body.deliveryFeeIqd,
    walletUsedIqd: body.walletUsedIqd,
    cashbackEarnedIqd: body.cashbackEarnedIqd,
    grossMarginIqd: body.grossMarginIqd,
    alreadyCredited: body.alreadyCredited === true,
    currentStreakCount: body.currentStreakCount,
    streakWindowStartMs: body.streakWindowStartMs,
    hasPendingReferral: body.hasPendingReferral === true,
    rules: body.rules,
  });

  // Trigger closed-app OneSignal push notification if not explicitly skipped
  let pushResult = {
    sent: false,
    skipped: body.skipPush === true,
    httpStatus: 0,
    error: undefined,
  };

  if (body.skipPush !== true) {
    try {
      const pushEvent = {
        httpMethod: 'POST',
        headers: event?.headers || {},
        body: JSON.stringify({
          userId,
          subscriptionId: subscriptionId || undefined,
          orderId: orderNumber || orderId,
          department: sanitizeString(body.department, 32) || 'grocery',
          lang: sanitizeString(body.lang, 8) || 'ku',
          savings: Math.max(0, Math.round(toSafeNumber(body.savingsIqd, 0))),
          url: sanitizeString(body.url, 300) || undefined,
          apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
        }),
      };

      const pushResp = await sendDeliveredPushHandler(pushEvent);
      let parsedPush = {};
      try {
        parsedPush = pushResp?.body ? JSON.parse(pushResp.body) : {};
      } catch {
        parsedPush = {};
      }

      pushResult = {
        sent: pushResp.statusCode >= 200 && pushResp.statusCode < 300 && parsedPush.ok === true,
        skipped: false,
        httpStatus: pushResp.statusCode || 500,
        id: parsedPush.id,
        recipients: parsedPush.recipients,
        error: parsedPush.error,
      };
    } catch (err) {
      pushResult = {
        sent: false,
        skipped: false,
        httpStatus: 500,
        error: err instanceof Error ? err.message : 'Unable to send OneSignal push.',
      };
    }
  }

  return jsonResponse(200, {
    ok: true,
    orderId,
    orderNumber: orderNumber || orderId,
    settlement,
    push: pushResult,
  });
}
