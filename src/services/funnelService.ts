import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import type { FunnelEventName, FunnelEventRecord, Language } from '../types/grocery';
import { isValidFunnelEventName } from '../utils/funnelEngine';

const FUNNEL_SESSION_KEY = 'suppermart_funnel_session_id_v1';
const FUNNEL_LOCAL_BUFFER_KEY = 'suppermart_funnel_events_v1';
const FUNNEL_DEDUP_PREFIX = 'suppermart_funnel_once_';

export function getOrCreateFunnelSessionId(): string {
  if (typeof window === 'undefined') return 'ssr-session';
  try {
    const existing = window.sessionStorage.getItem(FUNNEL_SESSION_KEY);
    if (existing && existing.length >= 8) return existing;
    const next = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem(FUNNEL_SESSION_KEY, next);
    return next;
  } catch {
    return `sess_${Date.now().toString(36)}`;
  }
}

function appendLocalFunnelEvent(record: FunnelEventRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(FUNNEL_LOCAL_BUFFER_KEY);
    const list = raw ? (JSON.parse(raw) as FunnelEventRecord[]) : [];
    const safeList = Array.isArray(list) ? list : [];
    const next = [record, ...safeList].slice(0, 100);
    window.localStorage.setItem(FUNNEL_LOCAL_BUFFER_KEY, JSON.stringify(next));
  } catch {
    // non-fatal
  }
}

function shouldSkipSessionOnce(onceKey?: string): boolean {
  if (!onceKey || typeof window === 'undefined') return false;
  try {
    const fullKey = `${FUNNEL_DEDUP_PREFIX}${onceKey}`;
    if (window.sessionStorage.getItem(fullKey) === '1') {
      return true;
    }
    window.sessionStorage.setItem(fullKey, '1');
    return false;
  } catch {
    return false;
  }
}

export async function trackFunnelEvent(
  eventName: FunnelEventName,
  options?: {
    uid?: string | null;
    orderId?: string | null;
    productId?: string | null;
    code?: string | null;
    valueIqd?: number;
    language?: Language;
    oncePerSessionKey?: string;
  }
): Promise<void> {
  if (!isValidFunnelEventName(eventName)) return;
  if (shouldSkipSessionOnce(options?.oncePerSessionKey)) return;

  const sessionId = getOrCreateFunnelSessionId();
  const nowMs = Date.now();
  const eventId = `fe_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const activeUid = options?.uid || auth.currentUser?.uid || null;

  const record: FunnelEventRecord = {
    id: eventId,
    eventName,
    sessionId,
    uid: activeUid,
    orderId: options?.orderId ?? null,
    productId: options?.productId ?? null,
    code: options?.code ? options.code.trim().toUpperCase().slice(0, 32) : null,
    valueIqd:
      typeof options?.valueIqd === 'number' && Number.isFinite(options.valueIqd)
        ? Math.max(0, Math.round(options.valueIqd))
        : 0,
    language: options?.language ?? 'ku',
    createdAtMs: nowMs,
  };

  appendLocalFunnelEvent(record);

  if (!auth.currentUser) return;
  try {
    await setDoc(doc(db, 'funnelEvents', eventId), {
      eventName: record.eventName,
      sessionId: record.sessionId,
      uid: record.uid,
      orderId: record.orderId,
      productId: record.productId,
      code: record.code,
      valueIqd: record.valueIqd,
      language: record.language,
      createdAtMs: record.createdAtMs,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Analytics must never interrupt shopping or admin workflows
  }
}

export async function fetchFunnelEventsAdmin(days = 30): Promise<FunnelEventRecord[]> {
  const cutoffMs = Date.now() - Math.max(1, days) * 24 * 60 * 60 * 1000;
  try {
    const q = query(
      collection(db, 'funnelEvents'),
      where('createdAtMs', '>=', cutoffMs),
      orderBy('createdAtMs', 'desc'),
      limit(1000)
    );
    const snap = await getDocs(q);
    const items: FunnelEventRecord[] = [];
    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      const eventName = String(data.eventName || '');
      if (!isValidFunnelEventName(eventName)) continue;
      items.push({
        id: d.id,
        eventName,
        sessionId: String(data.sessionId || d.id),
        uid: typeof data.uid === 'string' ? data.uid : null,
        orderId: typeof data.orderId === 'string' ? data.orderId : null,
        productId: typeof data.productId === 'string' ? data.productId : null,
        code: typeof data.code === 'string' ? data.code : null,
        valueIqd: typeof data.valueIqd === 'number' ? data.valueIqd : 0,
        language:
          data.language === 'ku' || data.language === 'ar' || data.language === 'en'
            ? data.language
            : 'ku',
        createdAtMs:
          typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now(),
      });
    }
    return items;
  } catch {
    return [];
  }
}
