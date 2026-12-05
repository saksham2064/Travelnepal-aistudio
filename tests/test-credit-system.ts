import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CREDIT_COSTS,
  PRO_PRICING,
  SAMPLE_QR_IMAGE_PATH,
  WALLET_CONSTANTS,
  computeBucketDeduction,
  computeDailyClaim,
  detectRegionCurrency,
  isSubscriptionActive,
} from '../src/lib/billingConfig.ts';
import { createGuestTracker } from '../server/creditService.ts';

let passed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('Free-first bucket deduction splits across free and paid balances accurately', () => {
  const split = computeBucketDeduction(2, 2500, CREDIT_COSTS.HEAVY_FILE_ANALYSIS);
  assert.equal(split.ok, true);
  if (split.ok) {
    assert.equal(split.fromFree, 2);
    assert.equal(split.fromPaid, 3);
    assert.equal(split.nextFree, 0);
    assert.equal(split.nextPaid, 2497);
    assert.equal(split.nextTotal, 2497);
  }

  const exact = computeBucketDeduction(3, 0, CREDIT_COSTS.ADVANCED_FULL_ITINERARY);
  assert.equal(exact.ok, true);
  if (exact.ok) {
    assert.equal(exact.nextTotal, 0);
  }

  const short = computeBucketDeduction(1, 1, CREDIT_COSTS.ADVANCED_FULL_ITINERARY);
  assert.equal(short.ok, false);
  if (!short.ok) {
    assert.equal(short.available, 2);
  }
});

test('Daily +10 login credit enforces 24h cooldown and 100-credit free bucket cap', () => {
  const now = 1_700_000_000_000;
  const tooSoon = computeDailyClaim(50, now - 12 * 60 * 60 * 1000, now);
  assert.equal(tooSoon.eligible, false);
  assert.equal(tooSoon.granted, 0);
  assert.ok(tooSoon.msUntilNextClaim > 0);

  const eligible = computeDailyClaim(50, now - WALLET_CONSTANTS.DAILY_COOLDOWN_MS, now);
  assert.equal(eligible.eligible, true);
  assert.equal(eligible.granted, 10);
  assert.equal(eligible.nextFree, 60);

  const nearCap = computeDailyClaim(96, now - WALLET_CONSTANTS.DAILY_COOLDOWN_MS - 1000, now);
  assert.equal(nearCap.eligible, true);
  assert.equal(nearCap.granted, 4);
  assert.equal(nearCap.nextFree, 100);

  const atCap = computeDailyClaim(100, now - WALLET_CONSTANTS.DAILY_COOLDOWN_MS - 1000, now);
  assert.equal(atCap.eligible, true);
  assert.equal(atCap.granted, 0);
  assert.equal(atCap.atCap, true);
});

test('Subscription active check respects plan tier and expiry timestamp', () => {
  const now = Date.parse('2026-06-01T00:00:00Z');
  assert.equal(isSubscriptionActive('free', '2026-07-01T00:00:00Z', now), false);
  assert.equal(isSubscriptionActive('pro', '2026-07-01T00:00:00Z', now), true);
  assert.equal(isSubscriptionActive('pro', '2026-05-01T00:00:00Z', now), false);
  assert.equal(isSubscriptionActive('pro', null, now), true);
});

test('Geo-region pricing detection maps Nepal signals to NPR 449 and abroad to $19.99 USD', () => {
  assert.equal(detectRegionCurrency({ visitorType: 'domestic' }).currency, 'NPR');
  assert.equal(detectRegionCurrency({ profileCountry: 'Nepal' }).currency, 'NPR');
  assert.equal(detectRegionCurrency({ countryHeader: 'NP' }).currency, 'NPR');
  assert.equal(detectRegionCurrency({ timezone: 'Asia/Kathmandu' }).currency, 'NPR');
  assert.equal(detectRegionCurrency({ locale: 'ne-NP' }).currency, 'NPR');
  assert.equal(
    detectRegionCurrency({ timezone: 'America/New_York', locale: 'en-US', countryHeader: 'US' })
      .currency,
    'USD'
  );
  assert.equal(PRO_PRICING.NPR.amountMinor, 449);
  assert.equal(PRO_PRICING.USD.amountMinor, 1999);
});

test('Guest allowance tracker grants exactly 3 free actions and denies the 4th', () => {
  const tracker = createGuestTracker(3);
  const key = 'guest-hash-test';
  assert.equal(tracker.peek(key).allowed, true);
  assert.equal(tracker.peek(key).remaining, 3);
  tracker.consume(key);
  tracker.consume(key);
  tracker.consume(key);
  assert.equal(tracker.peek(key).allowed, false);
  assert.equal(tracker.peek(key).remaining, 0);
});

test('Sample QR image asset exists and matches configured path', () => {
  assert.ok(SAMPLE_QR_IMAGE_PATH.startsWith('/src/assets/images/'));
  const diskPath = path.resolve(process.cwd(), SAMPLE_QR_IMAGE_PATH.slice(1));
  assert.equal(fs.existsSync(diskPath), true);
  assert.ok(fs.statSync(diskPath).size > 10000);
});

console.log(`\nCredit & billing tests completed: ${passed}/6 passed.`);
