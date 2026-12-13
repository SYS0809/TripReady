import type { DayOutfit, Trip, TripDay } from '../types/trip';

export type WardrobeSlot =
  'top' | 'bottom' | 'footwear' | 'outerwear' | 'accessory';
export type WardrobeStatus = 'closet' | 'need';
export interface WardrobeChoice {
  key: string;
  travelerId: string;
  name: string;
  slot: WardrobeSlot;
  status: WardrobeStatus;
  packed: boolean;
  profile?: 'men' | 'women';
}
export interface OutfitPiece {
  key: string;
  name: string;
  slot: WardrobeSlot;
  label: string;
  days: number[];
}

const slots: Array<{ slot: WardrobeSlot; label: string }> = [
  { slot: 'top', label: 'Top' },
  { slot: 'bottom', label: 'Bottom' },
  { slot: 'footwear', label: 'Footwear' },
  { slot: 'outerwear', label: 'Layer' },
  { slot: 'accessory', label: 'Accessories' },
];

export function outfitPieces(days: TripDay[]): OutfitPiece[] {
  const pieces = new Map<string, OutfitPiece>();
  for (const day of days) {
    for (const { slot, label } of slots) {
      const name = (
        day.outfit[slot as keyof DayOutfit] as string | undefined
      )?.trim();
      if (!name || /^(none|n\/a|not needed)(\s|$|[.(])/i.test(name)) continue;
      const key = `${slot}:${name.toLocaleLowerCase().replace(/\s+/g, ' ')}`;
      const existing = pieces.get(key);
      if (existing) {
        if (!existing.days.includes(day.dayNumber))
          existing.days.push(day.dayNumber);
      } else {
        pieces.set(key, { key, name, slot, label, days: [day.dayNumber] });
      }
    }
  }
  return [...pieces.values()];
}

export function setWardrobeChoice(
  trip: Trip,
  travelerId: string,
  piece: OutfitPiece,
  status: WardrobeStatus | null,
): Trip {
  const choices = trip.wardrobeChoices ?? [];
  const previous = choices.find(
    (choice) => choice.travelerId === travelerId && choice.key === piece.key,
  );
  const remaining = choices.filter(
    (choice) => !(choice.travelerId === travelerId && choice.key === piece.key),
  );
  if (!status) return { ...trip, wardrobeChoices: remaining };
  return {
    ...trip,
    wardrobeChoices: [
      ...remaining,
      {
        key: piece.key,
        travelerId,
        name: piece.name,
        slot: piece.slot,
        status,
        packed:
          status === 'closet' && previous?.status === 'closet'
            ? previous.packed
            : false,
        profile: previous?.profile ?? trip.outfitProfiles?.[travelerId] ?? 'men',
      },
    ],
  };
}

export function toggleWardrobePacked(
  trip: Trip,
  travelerId: string,
  key: string,
): Trip {
  return {
    ...trip,
    wardrobeChoices: (trip.wardrobeChoices ?? []).map((choice) =>
      choice.travelerId === travelerId &&
      choice.key === key &&
      choice.status === 'closet'
        ? { ...choice, packed: !choice.packed }
        : choice,
    ),
  };
}

export function retailerSearchUrls(
  query: string,
  profile?: 'men' | 'women',
  slot?: WardrobeSlot,
): Array<{ name: string; url: string }> {
  if (profile) {
    let item = query;
    if (slot === 'footwear') {
      if (/sandal/i.test(query)) item = 'walking sandals';
      else if (/loafer/i.test(query)) item = 'loafers';
      else if (/flats/i.test(query)) item = 'comfortable flats';
      else if (/trail|hik/i.test(query)) item = 'trail walking shoes';
      else if (/trainer|sneaker|walking shoe/i.test(query)) item = 'walking trainers';
      else if (/closed.toe/i.test(query)) item = 'comfortable closed toe shoes';
    }
    query = `${profile} ${item}`;
  }
  const encoded = encodeURIComponent(query);
  return [
    { name: 'Amazon', url: `https://www.amazon.in/s?k=${encoded}` },
    {
      name: 'Myntra',
      url: `https://www.myntra.com/${encodeURIComponent(query.trim().replace(/\s+/g, '-'))}`,
    },
    { name: 'Flipkart', url: `https://www.flipkart.com/search?q=${encoded}` },
  ];
}
