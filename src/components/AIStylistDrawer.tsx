import React, { useEffect, useRef, useState } from 'react';
import { X, Sparkles, Loader2, Check, Plus, Shirt, ShoppingBag } from 'lucide-react';
import type { AIStylistSuggestion, Trip } from '../types/trip';
import { formatMoney } from '../utils/tripLogic';

interface AIStylistDrawerProps {
  isOpen: boolean;
  trip: Trip;
  selectedDayNumber: number;
  onSelectDayNumber: (dayNumber: number) => void;
  onClose: () => void;
  onApplyOutfitPatch: (
    dayNumber: number,
    patch: NonNullable<AIStylistSuggestion['outfitPatch']>
  ) => void;
  onAddGearSuggestion: (suggestion: AIStylistSuggestion) => void;
}

const QUICK_PROMPTS = [
  'Suggest a rainy-day swap that keeps temple modesty rules intact',
  'What missing packable gear do we need for humid coastal boat rides?',
  'Upgrade this look for a smart-casual rooftop dinner without packing extra shoes',
];

export const AIStylistDrawer: React.FC<AIStylistDrawerProps> = ({
  isOpen,
  trip,
  selectedDayNumber,
  onSelectDayNumber,
  onClose,
  onApplyOutfitPatch,
  onAddGearSuggestion,
}) => {
  const [promptInput, setPromptInput] = useState(QUICK_PROMPTS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<AIStylistSuggestion[]>([]);
  const [appliedIds, setAppliedIds] = useState<Record<string, boolean>>({});
  const requestRef = useRef<AbortController | null>(null);
  useEffect(() => () => { requestRef.current?.abort(); }, []);

  if (!isOpen) return null;

  const activeDay =
    trip.days.find((d) => d.dayNumber === selectedDayNumber) ?? trip.days[0];

  const handleAskStylist = async (customPrompt?: string) => {
    const query = (customPrompt ?? promptInput).trim();
    if (!query || !activeDay) return;

    setLoading(true);
    setError(null);
    const controller = new AbortController();
    requestRef.current?.abort();
    requestRef.current = controller;
    try {
      const res = await fetch('/api/ai/stylist', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: trip.destination,
          dayNumber: activeDay.dayNumber,
          city: activeDay.city,
          weather: activeDay.weather,
          outfit: activeDay.outfit,
          existingPacking: trip.packingItems.map((p) => p.name),
          requestPrompt: query,
        }),
      });
      const rawText = await res.text();
      let data: Record<string, any> = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = { error: rawText };
      }
      if (!res.ok) {
        throw new Error(data.error || 'Could not reach AI Stylist.');
      }
      if (!controller.signal.aborted) setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Failed to load stylist ideas.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Stylist and Packing Assistant"
      className="fixed inset-0 z-50 bg-black/35 flex justify-end"
    >
      <div className="w-full max-w-md bg-white h-full border-l border-[#EBEBEB] shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-[#EBEBEB] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#FF385C]" />
            <h2 className="font-display text-base font-bold text-[#222222]">
              AI Stylist &amp; Gear Concierge
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Stylist"
            className="p-1.5 rounded-lg text-[#717171] hover:bg-[#F7F7F7] hover:text-[#222222] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Day Context Selector */}
          <div className="rounded-2xl bg-[#F7F7F7] border border-[#EBEBEB] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="stylist-day-select"
                className="text-xs font-semibold text-[#222222]"
              >
                Styling Context
              </label>
              <select
                id="stylist-day-select"
                value={activeDay?.dayNumber ?? 1}
                onChange={(e) => onSelectDayNumber(Number(e.target.value))}
                className="px-2.5 py-1 rounded-lg border border-[#EBEBEB] bg-white text-xs font-semibold text-[#222222]"
              >
                {trip.days.map((d) => (
                  <option key={d.id} value={d.dayNumber}>
                    Day {d.dayNumber} · {d.city}
                  </option>
                ))}
              </select>
            </div>
            {activeDay && (
              <p className="text-xs text-[#717171]">
                {activeDay.weather.condition} ({activeDay.weather.highC}°C,{' '}
                {activeDay.weather.rainChancePct}% rain) · Current look:{' '}
                <span className="text-[#222222] font-medium">
                  {activeDay.outfit.title}
                </span>
              </p>
            )}
          </div>

          {/* Quick Prompt Chips */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#717171]">Quick Requests</p>
            <div className="flex flex-col gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setPromptInput(q);
                    handleAskStylist(q);
                  }}
                  className="text-left px-3 py-2 rounded-xl border border-[#EBEBEB] text-xs text-[#222222] hover:bg-[#F7F7F7] transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Stylist Prompt */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAskStylist();
            }}
            className="space-y-2"
          >
            <label
              htmlFor="stylist-custom-input"
              className="block text-xs font-semibold text-[#222222]"
            >
              Ask for swaps or missing gear
            </label>
            <textarea
              id="stylist-custom-input"
              rows={2}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#EBEBEB] text-sm text-[#222222]"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#FF385C] hover:bg-[#E03050] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Styling suggestions...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Get Recommendations
                </>
              )}
            </button>
          </form>

          {error && (
            <div className="rounded-xl bg-[#FF385C]/10 border border-[#FF385C]/30 px-3.5 py-2.5 text-xs text-[#222222] flex items-center justify-between gap-3">
              <span>{error}</span>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleAskStylist()}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-[#EBEBEB] font-semibold text-[#222222] hover:bg-[#F7F7F7] cursor-pointer"
              >
                Try Again
              </button>
            </div>
          )}

          {/* Suggestions List */}
          {suggestions.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-[#EBEBEB]">
              <p className="text-xs font-semibold text-[#222222]">
                One-Click Additions
              </p>
              {suggestions.map((sug) => {
                const isApplied = appliedIds[sug.id];
                return (
                  <div
                    key={sug.id}
                    className="rounded-2xl border border-[#EBEBEB] bg-white p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#FF385C]">
                        {sug.type === 'outfit_swap' ? (
                          <Shirt className="w-3.5 h-3.5" />
                        ) : (
                          <ShoppingBag className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {sug.type === 'outfit_swap'
                            ? `Day ${sug.dayNumber} Outfit Swap`
                            : 'Missing Gear'}
                        </span>
                      </div>
                      {sug.gearItem && (
                        <span className="font-mono-tabular text-xs font-bold text-[#222222]">
                          {formatMoney(sug.gearItem.priceUsd, trip.displayCurrency)}
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-sm font-bold text-[#222222]">
                      {sug.title}
                    </h3>
                    <p className="text-xs text-[#717171]">{sug.rationale}</p>

                    {sug.outfitPatch && (
                      <div className="text-[11px] text-[#222222] bg-[#F7F7F7] rounded-xl p-2.5 space-y-1">
                        {sug.outfitPatch.top && <p>Top: {sug.outfitPatch.top}</p>}
                        {sug.outfitPatch.bottom && <p>Bottom: {sug.outfitPatch.bottom}</p>}
                        {sug.outfitPatch.footwear && (
                          <p>Footwear: {sug.outfitPatch.footwear}</p>
                        )}
                        {sug.outfitPatch.outerwear && (
                          <p>Outerwear: {sug.outfitPatch.outerwear}</p>
                        )}
                      </div>
                    )}

                    {sug.gearItem && (
                      <p className="text-[11px] text-[#717171]">
                        {sug.gearItem.retailer} · {sug.gearItem.productNote}
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={isApplied}
                      onClick={() => {
                        if (sug.type === 'outfit_swap' && sug.outfitPatch) {
                          onApplyOutfitPatch(sug.dayNumber, sug.outfitPatch);
                        } else if (sug.gearItem) {
                          onAddGearSuggestion(sug);
                        }
                        setAppliedIds((prev) => ({ ...prev, [sug.id]: true }));
                      }}
                      className={`w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        isApplied
                          ? 'bg-[#008A05]/10 text-[#008A05]'
                          : 'bg-[#222222] hover:bg-black text-white'
                      }`}
                    >
                      {isApplied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Added to Trip
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          {sug.type === 'outfit_swap'
                            ? `Apply to Day ${sug.dayNumber}`
                            : 'Add to Shopping & Packing'}
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
