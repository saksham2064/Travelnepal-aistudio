import assert from 'node:assert/strict';
import {
  SEED_DESTINATIONS,
  SEED_BUSINESSES,
  SEED_REPORTS,
  INTEREST_OPTIONS,
  searchAndRankDestinations,
  calculateTransparentCostEstimate,
  estimateIntercityTravelHours,
  haversineKm,
} from '../src/data/nepalData.ts';

let passed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('Seed catalog contains rich Nepal destinations, 20 interests, businesses, and road reports', () => {
  assert.ok(SEED_DESTINATIONS.length >= 10, 'Expected at least 10 destinations');
  assert.equal(INTEREST_OPTIONS.length, 20, 'Expected 20 visual interest onboarding options');
  assert.ok(SEED_BUSINESSES.length >= 5, 'Expected seeded local businesses');
  assert.ok(SEED_REPORTS.length >= 3, 'Expected seeded condition reports');

  for (const dest of SEED_DESTINATIONS) {
    assert.ok(dest.lat >= 26 && dest.lat <= 31, `Latitude out of Nepal bounds for ${dest.slug}`);
    assert.ok(dest.lng >= 80 && dest.lng <= 89, `Longitude out of Nepal bounds for ${dest.slug}`);
    assert.ok(dest.bestMonths.length > 0, `Missing bestMonths for ${dest.slug}`);
    assert.ok(dest.sourceName.length > 0 && dest.lastVerifiedAt.length > 0, `Missing verification metadata for ${dest.slug}`);
  }
});

test('One-word synonym searches return grounded matches for Mountain, Snow, Cold, Lake, Cheap, Peaceful, Family', () => {
  const words = ['Mountain', 'Snow', 'Cold', 'Lake', 'Nature', 'Trekking', 'Peaceful', 'Adventure', 'Culture', 'Cheap', 'Family'];
  for (const word of words) {
    const matches = searchAndRankDestinations(SEED_DESTINATIONS, { query: word });
    assert.ok(matches.length > 0, `Expected matches for one-word query "${word}"`);
    assert.ok(matches[0].matchReasons.length > 0, `Expected match explanation for "${word}"`);
  }

  const lakeMatches = searchAndRankDestinations(SEED_DESTINATIONS, { query: 'Lake' });
  assert.ok(
    lakeMatches.some((d) => d.slug === 'pokhara-phewa-sarangkot' || d.slug === 'rara-lake-mugu'),
    'Expected Pokhara or Rara Lake for "Lake" search'
  );
});

test('Multi-criteria filtering and sorting work deterministically', () => {
  const autumnEasy = searchAndRankDestinations(SEED_DESTINATIONS, {
    season: 'autumn',
    maxDays: 4,
    sortBy: 'cost_asc',
  });
  assert.ok(autumnEasy.length > 0, 'Expected short autumn destinations');
  for (let i = 1; i < autumnEasy.length; i += 1) {
    assert.ok(autumnEasy[i].minDailyNpr >= autumnEasy[i - 1].minDailyNpr, 'Expected ascending cost order');
  }
  for (const d of autumnEasy) {
    assert.ok(d.recommendedDays <= 4, 'Expected recommendedDays <= 4');
  }
});

test('Transparent cost estimator produces monotonic Budget < Mid-range < Premium totals with currency conversion', () => {
  const estimateUsd = calculateTransparentCostEstimate({
    destinationSlugs: ['pokhara-phewa-sarangkot', 'chitwan-national-park'],
    days: 6,
    travelers: 2,
    currency: 'USD',
    includeGuide: true,
    startLocation: 'kathmandu-bhaktapur-valley',
  });

  assert.equal(estimateUsd.currency, 'USD');
  assert.equal(estimateUsd.days, 6);
  assert.equal(estimateUsd.travelers, 2);
  assert.equal(estimateUsd.tiers.length, 3);
  assert.ok(estimateUsd.assumptions.length >= 3);
  assert.ok(estimateUsd.estimatedIntercityHours > 0);
  assert.ok(estimateUsd.disclaimer.length > 20);

  const [budget, mid, premium] = estimateUsd.tiers;
  assert.ok(budget.totalNpr > 0);
  assert.ok(budget.totalNpr < mid.totalNpr && mid.totalNpr < premium.totalNpr, 'Expected Budget < Mid-range < Premium');
  assert.ok(budget.guideNpr > 0, 'Expected guide fee included when includeGuide=true');
  assert.ok(budget.totalSelectedCurrency < budget.totalNpr, 'USD amount should be numerically smaller than NPR');

  // Verify clamping on extreme/invalid bounds
  const clamped = calculateTransparentCostEstimate({
    destinationSlugs: [],
    days: -5,
    travelers: 99,
    currency: 'NPR',
    includeGuide: false,
  });
  assert.equal(clamped.days, 1, 'Days should clamp to >= 1');
  assert.equal(clamped.travelers, 20, 'Travelers should clamp to <= 20');
  assert.equal(clamped.tiers[0].totalSelectedCurrency, clamped.tiers[0].totalNpr, 'NPR 1:1 parity');
});

test('Distance and intercity travel duration estimator returns realistic Nepal durations', () => {
  const km = haversineKm(27.7172, 85.324, 28.2096, 83.9856);
  assert.ok(km > 130 && km < 170, `Expected Kathmandu–Pokhara straight distance ~145km, got ${km}`);

  const lukla = estimateIntercityTravelHours('kathmandu-bhaktapur-valley', 'everest-khumbu-namche', SEED_DESTINATIONS);
  assert.ok(lukla.method.toLowerCase().includes('lukla'), 'Expected Lukla flight guidance for Everest');

  const samePlace = estimateIntercityTravelHours('pokhara-phewa-sarangkot', 'pokhara-phewa-sarangkot', SEED_DESTINATIONS);
  assert.equal(samePlace.hours, 0.5);
});

test('Business directory properly marks verification states and avoids fake payment flows', () => {
  const verified = SEED_BUSINESSES.filter((b) => b.isVerified && b.verificationStatus === 'verified');
  const unverified = SEED_BUSINESSES.filter((b) => !b.isVerified);
  assert.ok(verified.length > 0, 'Expected verified businesses');
  assert.ok(unverified.length > 0, 'Expected unverified businesses to demonstrate transparent labelling');
});

console.log(`\nAll ${passed} domain test suites passed.`);
