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
