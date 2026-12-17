import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isDynamicImportError,
  retryDynamicImport,
} from './lazyWithRetry.ts';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

describe('lazyWithRetry', () => {
  it('detects dynamic import errors across browsers and ignores unrelated errors', () => {
    assert.equal(
      isDynamicImportError(
        new TypeError(
          'Failed to fetch dynamically imported module: https://example.com/src/pages/MarketPage.tsx'
        )
      ),
      true
    );
    assert.equal(
      isDynamicImportError(new Error('Importing a module script failed.')),
      true
    );
    assert.equal(isDynamicImportError(new Error('ChunkLoadError: Loading chunk 12 failed')), true);
    assert.equal(isDynamicImportError(new Error('Cannot read properties of undefined')), false);
  });

  it('retries transient dynamic import failures and resolves when a retry succeeds', async () => {
    let calls = 0;
    const storage = createMemoryStorage();
    const res = await retryDynamicImport(
      async () => {
        calls += 1;
        if (calls < 3) {
          throw new TypeError('Failed to fetch dynamically imported module: MarketPage.tsx');
        }
        return { default: 'MarketPageComponent' };
      },
      {
        chunkName: 'MarketPage',
        retries: 2,
        delaysMs: [0, 0],
        sleep: async () => {},
        storage,
      }
    );

    assert.equal(calls, 3);
    assert.deepEqual(res, { default: 'MarketPageComponent' });
  });

  it('does not retry non-import runtime errors', async () => {
    let calls = 0;
    await assert.rejects(
      () =>
        retryDynamicImport(
          async () => {
            calls += 1;
            throw new Error('Syntax or runtime bug');
          },
          {
            chunkName: 'Broken',
            retries: 2,
            sleep: async () => {},
            storage: createMemoryStorage(),
          }
        ),
      /Syntax or runtime bug/
    );
    assert.equal(calls, 1);
  });

  it('triggers reload once after retries exhaust and respects cooldown to prevent loops', async () => {
    const storage = createMemoryStorage();
    let reloadCount = 0;
    let currentTime = 100_000;

    // First failure triggers reload (never resolves while reloading)
    let settled = false;
    void retryDynamicImport(
      async () => {
        throw new TypeError('Failed to fetch dynamically imported module: MarketPage.tsx');
      },
      {
        chunkName: 'MarketPage',
        retries: 1,
        delaysMs: [0],
        sleep: async () => {},
        now: () => currentTime,
        storage,
        reload: () => {
          reloadCount += 1;
        },
      }
    ).finally(() => {
      settled = true;
    });

    await new Promise((r) => setTimeout(r, 20));
    assert.equal(reloadCount, 1);
    assert.equal(settled, false);

    // Second failure within cooldown (5s later) throws instead of reloading again
    currentTime += 5_000;
    await assert.rejects(
      () =>
        retryDynamicImport(
          async () => {
            throw new TypeError('Failed to fetch dynamically imported module: MarketPage.tsx');
          },
          {
            chunkName: 'MarketPage',
            retries: 1,
            delaysMs: [0],
            sleep: async () => {},
            now: () => currentTime,
            storage,
            reload: () => {
              reloadCount += 1;
            },
          }
        ),
      /Failed to fetch dynamically imported module/
    );
    assert.equal(reloadCount, 1);
  });
});
