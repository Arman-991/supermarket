import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RELOAD_COOLDOWN_MS = 15_000;
const RELOAD_KEY_PREFIX = 'suppermart_chunk_reload_';

/**
 * Detects browser dynamic-import / stale-chunk fetch errors across Chrome,
 * Safari, Firefox, and Vite dev/production bundles.
 */
export function isDynamicImportError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  return /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|chunkloaderror|loading chunk .* failed|load failed/i.test(
    message
  );
}

export interface RetryImportOptions {
  retries?: number;
  delaysMs?: number[];
  chunkName?: string;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  reload?: () => void;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

function getDefaultStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/**
 * Retries a dynamic `import()` factory on transient network / server-restart
 * module-fetch failures, and performs at most one guarded reload when a stale
 * chunk hash or dev-server restart prevents recovery.
 */
export async function retryDynamicImport<T>(
  importer: () => Promise<T>,
  options: RetryImportOptions = {}
): Promise<T> {
  const {
    retries = 2,
    delaysMs = [250, 650],
    chunkName = 'module',
    now = () => Date.now(),
    sleep = defaultSleep,
    storage = getDefaultStorage(),
    reload = () => {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    },
  } = options;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const mod = await importer();
      if (storage) {
        try {
          storage.removeItem(`${RELOAD_KEY_PREFIX}${chunkName}`);
        } catch {
          // ignore storage restrictions
        }
      }
      return mod;
    } catch (error) {
      lastError = error;
      if (!isDynamicImportError(error)) {
        throw error;
      }
      if (attempt < retries) {
        const waitMs = delaysMs[attempt] ?? 500;
        await sleep(waitMs);
      }
    }
  }

  // After retries fail on a dynamic import error, trigger a single guarded reload
  if (isDynamicImportError(lastError) && storage) {
    const key = `${RELOAD_KEY_PREFIX}${chunkName}`;
    try {
      const lastReloadAt = Number(storage.getItem(key) || '0');
      const currentMs = now();
      if (!Number.isFinite(lastReloadAt) || currentMs - lastReloadAt > RELOAD_COOLDOWN_MS) {
        storage.setItem(key, String(currentMs));
        reload();
        // Keep promise pending briefly while browser reloads so ErrorBoundary does not flash
        return new Promise<T>(() => {
          // intentionally unresolved during page reload
        });
      }
    } catch {
      // Fall through and let ErrorBoundary handle it
    }
  }

  throw lastError;
}

/**
 * Drop-in replacement for React.lazy with automatic retry & stale-chunk reload recovery.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  chunkName: string
): LazyExoticComponent<T> {
  return lazy(() => retryDynamicImport(importer, { chunkName }));
}
