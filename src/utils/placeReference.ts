import { useEffect, useState } from 'react';
import type { PlaceMatch, PlaceQuery } from '../../api/_lib/placeMedia';
import type { ItineraryStop, TripDay } from '../types/trip';

const cache = new Map<string, { request: Promise<PlaceMatch | null>; expires: number }>();

export function cityPlace(day?: TripDay): PlaceQuery | undefined {
  return day?.countryCode ? { name: day.city, country: day.countryCode.toUpperCase() } : undefined;
}

export function stopPlace(stop: ItineraryStop, parentCity: string): PlaceQuery | undefined {
  return stop.countryCode ? { name: stop.locationName, city: stop.city || parentCity, country: stop.countryCode.toUpperCase() } : undefined;
}

/** Day photos illustrate an actual stop, not the city's generic cover. */
export function dayPhotoCandidates(days: readonly Pick<TripDay, 'city' | 'countryCode' | 'stops'>[]): PlaceQuery[][] {
  const normalized = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');
  const cities = new Set(days.map(day => normalized(day.city)));
  const seen = new Set<string>();
  return days.map(day => {
    const candidates: PlaceQuery[] = [];
    for (const stop of day.stops) {
      const place = stopPlace({ ...stop, countryCode: stop.countryCode || day.countryCode }, day.city);
      const placeName = place?.name.trim();
      if (!place || !placeName || cities.has(normalized(placeName)) || normalized(placeName) === normalized(place.city || '')) continue;
      const key = normalized(placeName) + '|' + normalized(place.city || '') + '|' + place.country;
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({ ...place, name: placeName });
      if (candidates.length === 3) break;
    }
    return candidates;
  });
}

function requestPlace(key: string) {
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.request;
  if (cache.size >= 120) cache.delete(cache.keys().next().value!);
  const entry = { request: Promise.resolve<PlaceMatch|null>(null), expires: Date.now() + 3600000 };
  entry.request = (async () => {
    const response = await fetch('/api/places/reference?' + key, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) return null;
    return (await response.json()).place as PlaceMatch | null;
  })().catch(() => null).then(place => {
    if (!place || place.photoStatus === 'unavailable') entry.expires = Date.now() + 60000;
    return place;
  });
  cache.set(key, entry);
  return entry.request;
}

export function usePlaceReference(place?: PlaceQuery, enabled = true) {
  const query = place ? new URLSearchParams({ name: place.name, country: place.country,
    ...(place.city ? { city: place.city } : {}) }).toString() : '';
  const [state, setState] = useState<{ query: string; place: PlaceMatch | null }>();
  useEffect(() => {
    if (!query || !enabled) return;
    let canceled = false;
    void requestPlace(query).then(ref => { if (!canceled) setState({ query, place: ref }); });
    return () => { canceled = true; };
  }, [query, enabled]);
  return state?.query === query ? state.place : undefined;
}
