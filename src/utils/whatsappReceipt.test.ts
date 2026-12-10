import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { OrderRecord } from '../types/grocery';
import {
  buildReferralWhatsAppShareUrl,
  buildTransactionalWhatsAppReceipt,
} from './whatsappReceipt';

describe('whatsappReceipt', () => {
  const sampleOrder: OrderRecord = {
    id: 'sm-2044_1',
    orderNumber: 'SM-2044',
    userId: 'u-1',
    customerName: 'Sara Ali',
    phoneDisplay: '0750 744 2404',
    phoneNormalized: '9647507442404',
    addressText: 'Empire World',
    buildingNotes: 'Building C',
    gps: null,
    googleMapsUrl: '',
    items: [
      {
        productId: 'p-1',
        nameKu: 'تەماتە',
        nameAr: 'طماطم',
        nameEn: 'Fresh Tomatoes',
        size: '1 kg',
        quantity: 2,
        ourPrice: 1250,
        marketPrice: 1750,
        lineTotal: 2500,
      },
    ],
    subtotal: 20000,
    totalSavings: 3500,
    deliveryFee: 0,
    grandTotal: 20000,
    walletUsed: 2000,
    cashbackEarned: 1000,
    codTotal: 18000,
    deliverySlot: 'Express (~45 min)',
    landmarkNote: 'Near Gate 2',
    status: 'New',
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };

  it('builds English transactional receipt with Cash Bank applied and exact COD amount', () => {
    const receipt = buildTransactionalWhatsAppReceipt(sampleOrder, 'en');
    assert.equal(receipt.customerPhoneNormalized, '9647507442404');
    assert.match(receipt.text, /Snap Market Order Receipt/);
    assert.match(receipt.text, /Cash Bank Applied: -2,000 IQD/);
    assert.match(receipt.text, /Cash to Pay Driver \(COD\): 18,000 IQD/);
    assert.match(receipt.text, /Verified Savings: 3,500 IQD/);
    assert.ok(receipt.whatsappUrl.startsWith('https://wa.me/9647507442404?text='));
  });

  it('builds Kurdish referral share URL with Give 1,500 IQD, Get 1,500 IQD code', () => {
    const url = buildReferralWhatsAppShareUrl({
      referralCode: 'SNAP-AB12CD',
      rewardIqd: 1500,
      lang: 'ku',
      appOrigin: 'https://supermarket-bxpf.netlify.app',
    });
    assert.ok(url.startsWith('https://wa.me/?text='));
    assert.match(decodeURIComponent(url), /SNAP-AB12CD/);
    assert.match(decodeURIComponent(url), /1,500/);
  });
});
