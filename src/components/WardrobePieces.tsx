import { useState } from 'react';
import type { Trip } from '../types/trip';
import {
  retailerSearchUrls,
  type OutfitPiece,
  type WardrobeStatus,
} from '../utils/wardrobe';

interface Props {
  trip: Trip;
  travelerId: string;
  pieces: OutfitPiece[];
  onChange: (
    travelerId: string,
    piece: OutfitPiece,
    status: WardrobeStatus | null,
  ) => void;
}

export function WardrobePieces({ trip, travelerId, pieces, onChange }: Props) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  if (!travelerId)
    return (
      <p className="text-sm text-[#717171]">
        Add a traveler to plan a wardrobe.
      </p>
    );
  return (
    <div className="space-y-3">
      {pieces.map((piece) => {
        const choice = (trip.wardrobeChoices ?? []).find(
          (item) => item.key === piece.key && item.travelerId === travelerId,
        );
        const isOpen = openKey === piece.key;
        return (
          <div
            key={piece.key}
            className="rounded-xl border border-[#e9e5e3] bg-white p-3"
          >
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#8a7779]">
              {piece.label} · {piece.days.map((day) => 'Day ' + day).join(', ')}
            </p>
            <p className="mt-1 text-sm font-semibold text-[#222]">
              {piece.name}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={choice?.status === 'closet'}
                onClick={() =>
                  onChange(
                    travelerId,
                    piece,
                    choice?.status === 'closet' ? null : 'closet',
                  )
                }
                className={
                  choice?.status === 'closet'
                    ? 'rounded-full border border-[#008a05] bg-[#eaf7ec] px-3 py-1.5 text-xs font-semibold text-[#006b04]'
                    : 'rounded-full border border-[#dedede] px-3 py-1.5 text-xs font-semibold text-[#555] hover:bg-[#f7f7f7]'
                }
              >
                In my closet
              </button>
              <button
                type="button"
                aria-pressed={choice?.status === 'need'}
                onClick={() =>
                  onChange(
                    travelerId,
                    piece,
                    choice?.status === 'need' ? null : 'need',
                  )
                }
                className={
                  choice?.status === 'need'
                    ? 'rounded-full border border-[#ff385c] bg-[#fff0f2] px-3 py-1.5 text-xs font-semibold text-[#c62647]'
                    : 'rounded-full border border-[#dedede] px-3 py-1.5 text-xs font-semibold text-[#555] hover:bg-[#f7f7f7]'
                }
              >
                Need to buy
              </button>
              {choice?.status === 'need' && (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenKey(isOpen ? null : piece.key)}
                  className="rounded-full px-3 py-1.5 text-xs font-semibold text-[#d52f50] hover:underline"
                >
                  {isOpen ? 'Hide stores' : 'Find in stores'}
                </button>
              )}
            </div>
            {choice?.status === 'need' && isOpen && (
              <div className="mt-3 rounded-lg bg-[#faf8f7] p-3">
                <p className="mb-2 text-xs text-[#717171]">
                  Search results open on the retailer’s site. Prices and
                  availability vary.
                </p>
                <div className="flex flex-wrap gap-2">
                  {retailerSearchUrls(piece.name).map((store) => (
                    <a
                      key={store.name}
                      href={store.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-[#ddd] bg-white px-3 py-2 text-xs font-semibold text-[#222] hover:border-[#ff385c]"
                    >
                      Search {store.name} ↗
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
