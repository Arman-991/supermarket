import type {
  Language,
  OrderDepartmentId,
  OrderRecord,
  OrderStatus,
  UserProfile,
} from '../types/grocery';
import { buildDepartmentDeliveredMessage } from './departmentsLogic';
import { normalizeIraqiPhone } from './supermarketLogic';

export type PushEligibleOrderStatus = Extract<OrderStatus, 'Confirmed' | 'Delivered'>;

export interface OrderPushMessageInput {
  status: PushEligibleOrderStatus;
  orderNumber: string;
  customerName: string;
  departmentId?: OrderDepartmentId;
  orderSavings: number;
  lifetimeSavings: number;
  language: Language;
}

export interface PushNotificationCopy {
  title: string;
  body: string;
}

export {
  buildOneSignalNotificationPayload,
  extractOneSignalErrorMessage,
  type OneSignalNotificationPayload,
} from './oneSignalPayload';

function fallbackCustomerName(name: string, language: Language): string {
  const cleaned = name.trim();
  if (cleaned) return cleaned;
  if (language === 'ku') return 'بەڕێز';
  if (language === 'ar') return 'عزيزنا';
  return 'friend';
}

/**
 * Pure trilingual copy builder for native Median / OneSignal push notifications.
 * Confirmed uses a warm neighborhood tone; Delivered matches the order's department
 * (`grocery`, `food-restaurants`, `clothes`, `cosmetics`, `home`, `electronics`, or `mixed`).
 */
export function buildOrderPushMessage(
  input: OrderPushMessageInput
): PushNotificationCopy {
  const name = fallbackCustomerName(input.customerName, input.language);
  const orderNum = input.orderNumber.trim() || 'SM';
  const orderSav = Math.max(0, Math.round(input.orderSavings || 0));

  if (input.status === 'Confirmed') {
    if (input.language === 'ku') {
      return {
        title: `داواکارییەکەت پەسەند کرا! (${orderNum})`,
        body: `سڵاو ${name}، داواکارییەکەت دڵنیاکرایەوە و ئێستا بە تازەیی بۆت ئامادە دەکەین.`,
      };
    }
    if (input.language === 'ar') {
      return {
        title: `تم تأكيد طلبك! (${orderNum})`,
        body: `أهلاً ${name}، تم قبول طلبك ونحن الآن نجهّزه لك بعناية للتوصيل.`,
      };
    }
    return {
      title: `Your order is confirmed! (${orderNum})`,
      body: `Hi ${name}, we've confirmed your order and are packing it fresh for delivery.`,
    };
  }

  // Delivered — exact department-aware copy matching public/sw.js & in-app Delivered popup
  const deptMsg = buildDepartmentDeliveredMessage({
    departmentId: input.departmentId || 'grocery',
    lang: input.language,
    orderId: orderNum,
    savings: orderSav,
  });

  return {
    title: deptMsg.title,
    body: deptMsg.body,
  };
}

export function buildTestPushMessage(
  language: Language,
  departmentId: OrderDepartmentId = 'grocery'
): PushNotificationCopy {
  const deptMsg = buildDepartmentDeliveredMessage({
    departmentId,
    lang: language,
    orderId: 'SM-1042',
    savings: 2500,
  });
  return {
    title: deptMsg.title,
    body: deptMsg.body,
  };
}



/**
 * Computes the customer's orderSavings and cumulative lifetimeSavings when an Admin transitions
 * an order to Confirmed or Delivered, ensuring the newly Delivered order is counted exactly once.
 */
export function computeOrderAndLifetimeSavingsForPush(
  allOrders: OrderRecord[],
  targetOrder: OrderRecord,
  nextStatus: PushEligibleOrderStatus
): { orderSavings: number; lifetimeSavings: number } {
  const orderSavings = Math.max(0, Math.round(targetOrder.totalSavings || 0));
  let lifetimeSavings = 0;
  let targetIncluded = false;

  for (const order of allOrders) {
    const sameCustomer =
      (targetOrder.userId && order.userId === targetOrder.userId) ||
      (targetOrder.phoneNormalized &&
        order.phoneNormalized === targetOrder.phoneNormalized);
    if (!sameCustomer) continue;

    if (order.id === targetOrder.id) {
      targetIncluded = true;
      if (nextStatus === 'Delivered') {
        lifetimeSavings += Math.max(0, Math.round(order.totalSavings || 0));
      }
      continue;
    }

    if (order.status === 'Delivered') {
      lifetimeSavings += Math.max(0, Math.round(order.totalSavings || 0));
    }
  }

  if (!targetIncluded && nextStatus === 'Delivered') {
    lifetimeSavings += orderSavings;
  }

  return { orderSavings, lifetimeSavings };
}

/**
 * Resolves a test-notification target input that can be EITHER:
 * - an Iraqi phone number (matched against loaded users), OR
 * - a direct Firebase customer UID.
 */
export type PushTargetUserSummary = Pick<
  UserProfile,
  | 'uid'
  | 'phoneNormalized'
  | 'phoneDisplay'
  | 'fullName'
  | 'language'
  | 'onesignalSubscriptionId'
>;

export function resolveTargetUidFromInput(
  rawInput: string,
  users: PushTargetUserSummary[]
): {
  uid: string | null;
  matchedUser: PushTargetUserSummary | null;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) return { uid: null, matchedUser: null };

  // 1. Exact UID match in users list
  const byUid = users.find((u) => u.uid === trimmed);
  if (byUid) {
    return { uid: byUid.uid, matchedUser: byUid };
  }

  // 2. Iraqi phone number match
  const normalizedPhone = normalizeIraqiPhone(trimmed);
  if (normalizedPhone.valid) {
    const byPhone = users.find(
      (u) => u.phoneNormalized === normalizedPhone.phoneNormalized
    );
    if (byPhone) {
      return { uid: byPhone.uid, matchedUser: byPhone };
    }
    return { uid: null, matchedUser: null };
  }

  // 3. Otherwise treat as raw Firebase UID if valid ID pattern
  if (/^[a-zA-Z0-9_\-]{6,128}$/.test(trimmed)) {
    return { uid: trimmed, matchedUser: null };
  }

  return { uid: null, matchedUser: null };
}
