import test from 'node:test';
import assert from 'node:assert/strict';
import { MALAYSIA_TRIP } from '../data/malaysiaTrip';
import { resolveTravelerOutfit } from './outfitProfiles';

test('traveler outfit resolves profile, shared swaps and traveler swaps in order', () => {
  const day = MALAYSIA_TRIP.days[0];
  const [first, second] = MALAYSIA_TRIP.companions;
  const trip = {
    ...MALAYSIA_TRIP,
    outfitProfiles: { [first.id]: 'women' as const },
    outfitStyles: { [first.id]: 'modest' as const },
    sharedOutfitOverrides: { [day.id]: { top: 'Shared shirt', footwear: 'Shared trainers' } },
    outfitOverrides: { [first.id]: { [day.id]: { top: 'Personal blouse' } } },
  };
  const outfit = resolveTravelerOutfit(trip, day, first.id);
  assert.equal(outfit.top, 'Personal blouse');
  assert.equal(outfit.footwear, 'Shared trainers');
  assert.match(outfit.title, /women’s modest/);
  assert.equal(resolveTravelerOutfit(trip, day, second.id).top, 'Shared shirt');
  assert.notEqual(day.outfit.top, 'Shared shirt');
});
