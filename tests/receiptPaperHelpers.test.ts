import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDraftCartWhatsAppUrl,
  buildDraftReceiptRef,
  computeReceiptBazaarSavings,
  formatReceiptTimestamp,
  mapConfirmedOrderItems,
} from '../src/utils/receiptPaperHelpers.ts';

describe('Erbil Market Paper Receipt Helpers (Part 4)', () => {
  it('generates deterministic ERB-XXXX draft receipt references', () => {
    const refA = buildDraftReceiptRef(4, 27500);
    const refB = buildDraftReceiptRef(4, 27500);
    assert.equal(refA, refB);
    assert.match(refA, /^ERB-\d{4}$/);
  });

  it('formats tabular receipt timestamps cleanly without invalid dates', () => {
    const formatted = formatReceiptTimestamp(new Date('2026-12-20T10:05:00Z'));
    assert.match(formatted, /^\d{4}-\d{2}-\d{2} · \d{2}:\d{2}$/);
    const fallback = formatReceiptTimestamp('not-a-date');
    assert.match(fallback, /^\d{4}-\d{2}-\d{2} · \d{2}:\d{2}$/);
  });

  it('computes honest verified Bazaar comparison savings from marketPrice - ourPrice', () => {
    const savings = computeReceiptBazaarSavings([
      { product: { marketPrice: 12000, ourPrice: 9500 } as never, quantity: 2 },
      { product: { marketPrice: 2000, ourPrice: 2000 } as never, quantity: 1 },
      { product: { marketPrice: 1500, ourPrice: 1750 } as never, quantity: 3 },
    ]);
    assert.equal(savings, 5000);
  });

  it('builds a clean WhatsApp receipt/support URL containing Kurdish COD total & items', () => {
    const url = buildDraftCartWhatsAppUrl({
      receiptRef: 'ERB-4210',
      items: [
        { id: 'p1', name: 'تەماتەی تازە', quantity: 2, lineTotal: 2500 },
        { id: 'p2', name: 'ئاوی حەیات', quantity: 1, lineTotal: 2000 },
      ],
      subtotalIqd: 4500,
      deliveryFeeIqd: 1500,
      savingsIqd: 1250,
      totalDueIqd: 6000,
      language: 'ku',
      storeWhatsappPhone: '+964 750 123 4567',
      customerNeighborhood: 'ئیمپایەر، هەولێر',
    });

    assert.ok(url.startsWith('https://wa.me/9647501234567?text='));
    const decoded = decodeURIComponent(url.split('?text=')[1]);
    assert.ok(decoded.includes('ERB-4210'));
    assert.ok(decoded.includes('تەماتەی تازە'));
    assert.ok(decoded.includes('6,000'));
    assert.ok(decoded.includes('کاش لە کاتی وەرگرتن'));
    assert.ok(!/20-?min|fast delivery/i.test(decoded));
  });

  it('maps confirmed order items into localized receipt rows', () => {
    const rows = mapConfirmedOrderItems(
      [
        {
          productId: 'p1',
          nameKu: 'شیر',
          nameAr: 'حليب',
          nameEn: 'Milk',
          size: '1L',
          quantity: 3,
          ourPrice: 1500,
          marketPrice: 2000,
          lineTotal: 4500,
        },
      ],
      'ku'
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, 'شیر');
    assert.equal(rows[0].quantity, 3);
    assert.equal(rows[0].lineTotal, 4500);
  });
});
