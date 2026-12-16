import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppOtpFallbackLink,
  generateFourDigitOtp,
  normalizeIraqiWhatsAppPhone,
  shouldRequireWhatsAppOtp,
} from './whatsappOtpLogic';

describe('whatsappOtpLogic', () => {
  it('normalizes local Iraqi prefixes and international +964 numbers to E.164', () => {
    const cases = [
      { input: '0750 123 4567', e164: '+9647501234567', formatted: '+964 750 123 4567' },
      { input: '07511234567', e164: '+9647511234567', formatted: '+964 751 123 4567' },
      { input: '0770-987-6543', e164: '+9647709876543', formatted: '+964 770 987 6543' },
      { input: '07719876543', e164: '+9647719876543', formatted: '+964 771 987 6543' },
      { input: '07729876543', e164: '+9647729876543', formatted: '+964 772 987 6543' },
      { input: '07801112222', e164: '+9647801112222', formatted: '+964 780 111 2222' },
      { input: '07811112222', e164: '+9647811112222', formatted: '+964 781 111 2222' },
      { input: '07821112222', e164: '+9647821112222', formatted: '+964 782 111 2222' },
      { input: '07901112222', e164: '+9647901112222', formatted: '+964 790 111 2222' },
      { input: '+964 750 123 4567', e164: '+9647501234567', formatted: '+964 750 123 4567' },
      { input: '٠٧٥٠١٢٣٤٥٦٧', e164: '+9647501234567', formatted: '+964 750 123 4567' },
    ];

    for (const tc of cases) {
      const res = normalizeIraqiWhatsAppPhone(tc.input);
      assert.equal(res.valid, true, `Expected ${tc.input} to be valid`);
      assert.equal(res.e164, tc.e164);
      assert.equal(res.formattedE164, tc.formatted);
      assert.equal(res.phoneNormalized, tc.e164.slice(1));
    }
  });

  it('rejects non-Iraqi or malformed numbers', () => {
    assert.equal(normalizeIraqiWhatsAppPhone('12345').valid, false);
    assert.equal(normalizeIraqiWhatsAppPhone('+1 415 555 2671').valid, false);
    assert.equal(normalizeIraqiWhatsAppPhone('06501234567').valid, false);
    assert.equal(normalizeIraqiWhatsAppPhone('').valid, false);
  });

  it('skips OTP when profile is already verified for the same normalized phone', () => {
    const verifiedProfile = {
      whatsappVerified: true,
      phoneNormalized: '9647501234567',
      phoneDisplay: '0750 123 4567',
      phone: '0750 123 4567',
    };

    assert.equal(shouldRequireWhatsAppOtp(verifiedProfile, '07501234567'), false);
    assert.equal(shouldRequireWhatsAppOtp(verifiedProfile, '+964 750 123 4567'), false);
    assert.equal(shouldRequireWhatsAppOtp(verifiedProfile, '0770 123 4567'), true);
    assert.equal(
      shouldRequireWhatsAppOtp({ ...verifiedProfile, whatsappVerified: false }, '07501234567'),
      true
    );
    assert.equal(shouldRequireWhatsAppOtp(null, '07501234567'), true);
  });

  it('generates 4-digit numeric OTP codes between 1000 and 9999', () => {
    for (let i = 0; i < 50; i += 1) {
      const code = generateFourDigitOtp();
      assert.match(code, /^[1-9][0-9]{3}$/);
    }
  });

  it('builds a clean wa.me fallback link with encoded verification message', () => {
    const url = buildWhatsAppOtpFallbackLink('4829', '+9647501234567', 'en', '9647507442404');
    assert.ok(url.startsWith('https://wa.me/9647507442404?text='));
    const decoded = decodeURIComponent(url.split('?text=')[1]);
    assert.ok(decoded.includes('4829'));
    assert.ok(decoded.includes('+9647501234567'));
  });
});
