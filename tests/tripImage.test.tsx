import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TripImage } from '../src/components/TripImage';
import type { ItineraryStop } from '../src/types/trip';
import { dayPhotoCandidates } from '../src/utils/placeReference';

test('missing and blank trip images render a neutral placeholder without an img', () => {
  for (const src of ['', '  ', undefined]) {
    const html = renderToStaticMarkup(<TripImage src={src} alt="Trip cover" />);
    assert.doesNotMatch(html, /<img\b/);
    assert.match(html, /aria-hidden="true"/);
  }
});

test('a supplied destination image is retained', () => {
  const html = renderToStaticMarkup(<TripImage src="/nanyuki.jpg" alt="Nanyuki" />);
  assert.match(html, /<img\b[^>]*src="\/nanyuki\.jpg"[^>]*alt="Nanyuki"/);
});


const stop = (locationName: string, city?: string, countryCode?: string) =>
  ({ locationName, city, countryCode }) as ItineraryStop;

test('day photos prefer distinct stops and never look up the trip cities as day images', () => {
  const places = dayPhotoCandidates([
    { city: 'Kuala Lumpur', countryCode: 'MY', stops: [
      stop(' Kuala Lumpur '), stop('Petronas Towers'), stop('Petronas   TOWERS'), stop('KLCC Park'),
    ] },
    { city: 'Kuala Lumpur', countryCode: 'MY', stops: [stop('Petronas Towers'), stop('Central Market')] },
    { city: 'Genting Highlands', countryCode: 'MY', stops: [
      stop('Genting Highlands'), stop('Genting SkyWorlds', 'Genting Highlands', 'my'), stop('Chin Swee Caves Temple'),
    ] },
  ]);
  assert.deepEqual(places.map(day => day.map(place => place.name)), [
    ['Petronas Towers', 'KLCC Park'], ['Central Market'], ['Genting SkyWorlds', 'Chin Swee Caves Temple'],
  ]);
  assert.deepEqual(places[2][0], { name: 'Genting SkyWorlds', city: 'Genting Highlands', country: 'MY' });
});

test('day photo lookups are bounded and stay empty without a valid stop location', () => {
  const places = dayPhotoCandidates([
    { city: 'Kuala Lumpur', countryCode: 'MY', stops: ['A','B','C','D'].map(name => stop(name)) },
    { city: 'Unknown', stops: [stop('Without country')] },
  ]);
  assert.deepEqual(places.map(day => day.length), [3, 0]);
});

test('day card without eligible stops shows a clear photo placeholder', () => {
  const html = renderToStaticMarkup(<TripImage alt="Day 6" dayPlaces={[]} />);
  assert.match(html, /No verified photo/);
  assert.doesNotMatch(html, /<img\b/);
});
