import test from 'node:test';
import assert from 'node:assert/strict';
import { MALAYSIA_TRIP } from '../data/malaysiaTrip';
import {
  outfitPieces,
  retailerSearchUrls,
  setWardrobeChoice,
  toggleWardrobePacked,
} from './wardrobe';

test('wardrobe choices stay independent per traveler and synchronize to packing status', () => {
  const piece = outfitPieces(MALAYSIA_TRIP.days)[0];
  const [first, second] = MALAYSIA_TRIP.companions;
  let trip = setWardrobeChoice(MALAYSIA_TRIP, first.id, piece, 'need');
  trip = setWardrobeChoice(trip, second.id, piece, 'closet');
  assert.equal(trip.wardrobeChoices?.length, 2);
  trip = setWardrobeChoice(trip, first.id, piece, 'closet');
  trip = toggleWardrobePacked(trip, first.id, piece.key);
  assert.equal(
    trip.wardrobeChoices?.find((item) => item.travelerId === first.id)?.packed,
    true,
  );
  assert.equal(
    trip.wardrobeChoices?.find((item) => item.travelerId === second.id)?.packed,
    false,
  );
  trip = setWardrobeChoice(trip, first.id, piece, 'need');
  assert.equal(
    trip.wardrobeChoices?.find((item) => item.travelerId === first.id)?.packed,
    false,
  );
  trip = setWardrobeChoice(trip, first.id, piece, null);
  assert.equal(trip.wardrobeChoices?.length, 1);
  assert.deepEqual(trip.packingItems, MALAYSIA_TRIP.packingItems);
  assert.deepEqual(trip.shoppingItems, MALAYSIA_TRIP.shoppingItems);
});

test('capsule groups exact matching pieces across days and skips empty or absent pieces', () => {
  const days = MALAYSIA_TRIP.days.slice(0, 2).map((day) => ({
    ...day,
    outfit: { ...day.outfit, top: 'Linen shirt', outerwear: 'None needed' },
  }));
  const pieces = outfitPieces(days);
  assert.deepEqual(
    pieces.find((piece) => piece.name === 'Linen shirt')?.days,
    [1, 2],
  );
  assert.equal(
    pieces.some((piece) => piece.name === 'None needed'),
    false,
  );
});

test('retailer searches target the retailer named and encode the query', () => {
  const links = retailerSearchUrls('linen shirt & trousers');
  assert.deepEqual(
    links.map((link) => new URL(link.url).hostname),
    ['www.amazon.in', 'www.myntra.com', 'www.flipkart.com'],
  );
  assert.ok(links.every((link) => link.url.includes('%26')));
});
