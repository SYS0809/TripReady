import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBudgetSummary,
  calculateReadinessScore,
  convertCurrency,
  forkTrip,
  moveStopToDay,
  reorderStopInDay,
  toggleShoppingItemPurchased,
} from './tripLogic';
import { MALAYSIA_TRIP } from '../data/malaysiaTrip';

test('calculateReadinessScore returns bounded 0-100 score and updates when docs/outfits change', () => {
  const initial = calculateReadinessScore(MALAYSIA_TRIP);
  assert.ok(initial.total >= 0 && initial.total <= 100);
  assert.equal(initial.docsTotal, MALAYSIA_TRIP.documents.length);

  const allCompleted = {
    ...MALAYSIA_TRIP,
    documents: MALAYSIA_TRIP.documents.map((d) => ({ ...d, completed: true })),
    bookings: MALAYSIA_TRIP.bookings.map((b) => ({ ...b, status: 'Confirmed' as const })),
    packingItems: MALAYSIA_TRIP.packingItems.map((p) => ({ ...p, packed: true })),
    days: MALAYSIA_TRIP.days.map((d) => ({
      ...d,
      outfit: { ...d.outfit, finalized: true },
    })),
  };
  const ready = calculateReadinessScore(allCompleted);
  assert.equal(ready.total, 100);
});

test('convertCurrency converts accurately across USD, MYR, and INR', () => {
  assert.equal(convertCurrency(100, 'USD', 'USD'), 100);
  assert.equal(convertCurrency(100, 'USD', 'MYR'), 445);
  assert.equal(convertCurrency(445, 'MYR', 'USD'), 100);
  assert.equal(convertCurrency(100, 'USD', 'INR'), 8450);
});

test('calculateBudgetSummary computes actuals, category totals, and settle-up transfers', () => {
  const summary = calculateBudgetSummary(MALAYSIA_TRIP);
  assert.ok(summary.totalPlannedUsd > 0);
  assert.ok(summary.totalActualUsd > 0);
  assert.equal(summary.companionBalances.length, 3);

  const netSum = summary.companionBalances.reduce((acc, b) => acc + b.netUsd, 0);
  assert.ok(Math.abs(netSum) < 0.2, `Net sum should balance near 0, got ${netSum}`);
  assert.ok(summary.settlements.length > 0);
});

test('reorderStopInDay and moveStopToDay update itinerary stops cleanly', () => {
  const reordered = reorderStopInDay(
    MALAYSIA_TRIP.days,
    0,
    MALAYSIA_TRIP.days[0].stops[1].id,
    'up'
  );
  assert.equal(reordered[0].stops[0].id, MALAYSIA_TRIP.days[0].stops[1].id);

  const moved = moveStopToDay(
    MALAYSIA_TRIP.days,
    0,
    MALAYSIA_TRIP.days[0].stops[0].id,
    1
  );
  assert.equal(moved[0].stops.length, MALAYSIA_TRIP.days[0].stops.length - 1);
  assert.equal(moved[1].stops.length, MALAYSIA_TRIP.days[1].stops.length + 1);
});

test('toggleShoppingItemPurchased syncs purchased gear into Budget actual expenses without duplicates', () => {
  const unpurchased = MALAYSIA_TRIP.shoppingItems.find((s) => !s.purchased);
  assert.ok(unpurchased, 'Expected at least one unpurchased item in seed trip');

  const beforeSummary = calculateBudgetSummary(MALAYSIA_TRIP);
  const afterPurchase = toggleShoppingItemPurchased(MALAYSIA_TRIP, unpurchased.id);
  const afterSummary = calculateBudgetSummary(afterPurchase);

  assert.equal(
    afterSummary.totalActualUsd,
    Math.round((beforeSummary.totalActualUsd + unpurchased.priceUsd) * 100) / 100
  );

  // Toggling back removes the synced expense cleanly
  const reverted = toggleShoppingItemPurchased(afterPurchase, unpurchased.id);
  const revertedSummary = calculateBudgetSummary(reverted);
  assert.equal(revertedSummary.totalActualUsd, beforeSummary.totalActualUsd);
});

test('forkTrip creates an independent copy with a new slug', () => {
  const forked = forkTrip(MALAYSIA_TRIP);
  assert.notEqual(forked.slug, MALAYSIA_TRIP.slug);
  assert.ok(forked.title.includes('My Copy'));
  assert.equal(forked.days.length, MALAYSIA_TRIP.days.length);
});
