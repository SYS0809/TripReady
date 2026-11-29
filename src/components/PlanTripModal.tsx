import React, { useState } from 'react';
import { X, Sparkles, Loader2, Compass } from 'lucide-react';
import type { CurrencyCode, Trip } from '../types/trip';
import { DAY_COLORS } from '../data/malaysiaTrip';

interface PlanTripModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateTrip: (trip: Trip) => void;
}

export const PlanTripModal: React.FC<PlanTripModalProps> = ({
  isOpen,
  onClose,
  onCreateTrip,
}) => {
  const [destination, setDestination] = useState('Kyoto & Osaka, Japan');
  const [startDate, setStartDate] = useState('2027-04-04');
  const [endDate, setEndDate] = useState('2027-04-08');
  const [travelersText, setTravelersText] = useState('Alshu, Rhea, Kabir');
  const [styleVibe, setStyleVibe] = useState('Minimalist Architecture, Cherry Blossoms & Izakaya Trails');
  const [budgetCapUsd, setBudgetCapUsd] = useState('4200');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const travelers = travelersText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const handleGenerateWithAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!destination.trim()) {
      setError('Please enter a destination.');
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/generate-trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: destination.trim(),
          startDate,
          endDate,
          travelers: travelers.length > 0 ? travelers : ['Alshu', 'Rhea'],
          styleVibe: styleVibe.trim(),
          budgetCapUsd: Number(budgetCapUsd) || 3000,
          currency,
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
        throw new Error(data.error || 'Could not generate trip.');
      }
      if (!data.trip) {
        throw new Error('Unexpected response from AI trip generator.');
      }
      onCreateTrip(data.trip);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate trip.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBlankTrip = () => {
    if (!destination.trim()) {
      setError('Please enter a destination.');
      return;
    }
    const names = travelers.length > 0 ? travelers : ['Alshu'];
    const slug = `${destination
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-4)}`;

    const blankTrip: Trip = {
      id: slug,
      slug,
      title: `${destination.trim()} Trip`,
      destination: destination.trim(),
      startDate,
      endDate,
      styleVibe: styleVibe.trim() || 'Custom Itinerary',
      coverImageUrl: '/src/assets/images/malaysia_kl_skyline_1795947744536.jpg',
      budgetCapUsd: Number(budgetCapUsd) || 2500,
      displayCurrency: currency,
      companions: names.map((name, i) => ({
        id: `comp-${i}-${name.toLowerCase()}`,
        name,
        role: i === 0 ? 'Organizer' : 'Companion',
        initials: name.slice(0, 2).toUpperCase(),
        avatarColor: DAY_COLORS[i % DAY_COLORS.length],
      })),
      days: [
        {
          id: 'day-1',
          dayNumber: 1,
          date: startDate,
          city: destination.trim(),
          headline: `Day 1 Arrival in ${destination.trim()}`,
          color: DAY_COLORS[0],
          heroImageUrl: '/src/assets/images/penang_georgetown_street_1795947743100.jpg',
          weather: {
            condition: 'Partly Cloudy',
            highC: 24,
            lowC: 17,
            rainChancePct: 20,
            humidityPct: 60,
            summary: 'Comfortable arrival day.',
          },
          stops: [
            {
              id: 'stop-blank-1',
              timeBlock: 'Afternoon',
              timeLabel: '02:00 PM',
              title: 'Hotel Check-in & Neighborhood Stroll',
              category: 'Stay',
              locationName: destination.trim(),
              lat: 35.0116,
              lng: 135.7681,
              transitNote: 'Airport express transfer',
              estimatedCostUsd: 150,
              notes: 'Add stops directly inside the Itinerary builder.',
            },
          ],
          outfit: {
            id: 'outfit-blank-1',
            title: 'Travel Day Smart Layers',
            vibe: 'Relaxed Transit',
            top: 'Breathable cotton overshirt',
            bottom: 'Tailored stretch chinos',
            footwear: 'Walking sneakers',
            outerwear: 'Packable shell',
            accessory: 'Crossbody sling + sunglasses',
            dressCodeRule: 'Smart-casual layers suitable for local transit.',
            imageUrl: '/src/assets/images/outfit_flatlay_city_1795947743812.jpg',
            finalized: false,
          },
        },
      ],
      packingItems: [
        {
          id: 'pk-b-1',
          name: 'Passports & Travel Documents',
          category: 'Documents & Money',
          quantity: 1,
          assignee: 'Shared',
          packed: false,
        },
      ],
      shoppingItems: [],
      bookings: [],
      documents: [
        {
          id: 'doc-b-1',
          title: 'Passport Validity Check',
          subtitle: 'Verify 6+ months validity before departure',
          requiredFor: destination.trim(),
          dueLabel: 'Before departure',
          completed: false,
          assignee: 'Shared',
        },
      ],
      expenses: [],
    };
    onCreateTrip(blankTrip);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Plan New Trip"
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#EBEBEB] rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EBEBEB] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#FF385C]" />
            <h2 className="font-display text-lg font-bold text-[#222222]">
              Plan a New Trip
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#717171] hover:bg-[#F7F7F7] hover:text-[#222222] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleGenerateWithAI} className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl bg-[#FF385C]/10 border border-[#FF385C]/30 px-4 py-2.5 text-xs text-[#222222] flex items-center justify-between gap-3">
              <span>{error}</span>
              <button
                type="submit"
                disabled={loading}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-[#EBEBEB] font-semibold text-[#222222] hover:bg-[#F7F7F7] cursor-pointer"
              >
                Try Again
              </button>
            </div>
          )}

          <div>
            <label
              htmlFor="trip-destination"
              className="block text-xs font-semibold text-[#222222] mb-1.5"
            >
              Destination
            </label>
            <input
              id="trip-destination"
              type="text"
              required
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g., Kyoto & Osaka, Japan"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EBEBEB] text-sm text-[#222222]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="trip-start"
                className="block text-xs font-semibold text-[#222222] mb-1.5"
              >
                Start Date
              </label>
              <input
                id="trip-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EBEBEB] text-sm text-[#222222] font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="trip-end"
                className="block text-xs font-semibold text-[#222222] mb-1.5"
              >
                End Date
              </label>
              <input
                id="trip-end"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EBEBEB] text-sm text-[#222222] font-mono-tabular"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="trip-travelers"
                className="block text-xs font-semibold text-[#222222] mb-1.5"
              >
                Travel Companions (comma-separated)
              </label>
              <input
                id="trip-travelers"
                type="text"
                value={travelersText}
                onChange={(e) => setTravelersText(e.target.value)}
                placeholder="Alshu, Rhea, Kabir"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EBEBEB] text-sm text-[#222222]"
              />
            </div>
            <div>
              <label
                htmlFor="trip-budget"
                className="block text-xs font-semibold text-[#222222] mb-1.5"
              >
                Budget Cap (USD)
              </label>
              <input
                id="trip-budget"
                type="number"
                min="200"
                value={budgetCapUsd}
                onChange={(e) => setBudgetCapUsd(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EBEBEB] text-sm text-[#222222] font-mono-tabular"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="trip-vibe"
                className="block text-xs font-semibold text-[#222222] mb-1.5"
              >
                Style Vibe &amp; Interests
              </label>
              <input
                id="trip-vibe"
                type="text"
                value={styleVibe}
                onChange={(e) => setStyleVibe(e.target.value)}
                placeholder="Boutique stays, street food, walkable neighborhoods"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EBEBEB] text-sm text-[#222222]"
              />
            </div>
            <div>
              <label
                htmlFor="trip-currency"
                className="block text-xs font-semibold text-[#222222] mb-1.5"
              >
                Display Currency
              </label>
              <select
                id="trip-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EBEBEB] text-sm text-[#222222] bg-white"
              >
                <option value="USD">USD ($)</option>
                <option value="MYR">MYR (RM)</option>
                <option value="INR">INR (₹)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="SGD">SGD (S$)</option>
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-[#EBEBEB] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={loading}
              onClick={handleCreateBlankTrip}
              className="px-4 py-2.5 rounded-xl border border-[#EBEBEB] text-xs font-semibold text-[#222222] hover:bg-[#F7F7F7] disabled:opacity-50 cursor-pointer"
            >
              Create Blank Trip
            </button>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF385C] hover:bg-[#E03050] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating Itinerary &amp; Wardrobe...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Trip with AI
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
