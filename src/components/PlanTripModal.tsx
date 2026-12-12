import React, { useEffect, useRef, useState } from 'react';
import { X, Sparkles, Loader2 } from 'lucide-react';
import type { CurrencyCode, Trip } from '../types/trip';
import { DAY_COLORS } from '../data/malaysiaTrip';

interface PlanTripModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateTrip: (trip: Trip) => void;
}

export const PlanTripModal: React.FC<PlanTripModalProps> = (props) =>
  props.isOpen ? <PlanTripModalContent {...props} /> : null;

const PlanTripModalContent: React.FC<PlanTripModalProps> = ({
  isOpen,
  onClose,
  onCreateTrip,
}) => {
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [travelersText, setTravelersText] = useState('');
  const [styleVibe, setStyleVibe] = useState('');
  const [budgetCapUsd, setBudgetCapUsd] = useState('4200');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [step, setStep] = useState(0);
  const [fashionStyle, setFashionStyle] = useState('Relaxed');
  const [bagLimit, setBagLimit] = useState('Carry-on');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const pendingRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      pendingRequest.current?.abort();
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const travelers = travelersText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const tripPreferences = [
    styleVibe.trim(),
    `Outfit style: ${fashionStyle}`,
    `Luggage: ${bagLimit}`,
  ]
    .filter(Boolean)
    .join('; ');

  const handleGenerateWithAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pendingRequest.current || !validateTrip()) return;
    const controller = new AbortController();
    pendingRequest.current = controller;
    dialogRef.current?.focus();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/generate-trip', {
        signal: controller.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: destination.trim(),
          startDate,
          endDate,
          travelers: travelers.length > 0 ? travelers : ['Traveler'],
          styleVibe: tripPreferences,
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
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : 'Failed to generate trip.');
    } finally {
      pendingRequest.current = null;
      setLoading(false);
    }
  };

  const handleCreateBlankTrip = () => {
    if (!validateTrip()) return;
    const names = travelers.length > 0 ? travelers : ['Traveler'];
    const slug = `${destination
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${crypto.randomUUID()}`;

    const blankTrip: Trip = {
      id: slug,
      slug,
      title: `${destination.trim()} Trip`,
      destination: destination.trim(),
      startDate,
      endDate,
      styleVibe: tripPreferences,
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
          heroImageUrl:
            '/src/assets/images/penang_georgetown_street_1795947743100.jpg',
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
            imageUrl:
              '/src/assets/images/outfit_flatlay_city_1795947743812.jpg',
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

  const steps = ['The basics', 'Your crew', 'Your style', 'Review'];
  const inputClass =
    'mt-2 w-full rounded-xl border border-[#dedbd8] bg-white px-4 py-3 text-sm outline-none focus:border-[#ff385c] focus:ring-2 focus:ring-[#ff385c]/15';
  const labelClass = 'block text-sm font-semibold text-[#333]';

  const validateTrip = (throughStep = 3) => {
    if (!destination.trim() || !startDate || !endDate || endDate < startDate) {
      setError(
        'Add a destination and valid travel dates. Your end date must be on or after your start date.',
      );
      setStep(0);
      return false;
    }
    if (
      throughStep >= 1 &&
      (!Number.isFinite(Number(budgetCapUsd)) || Number(budgetCapUsd) < 200)
    ) {
      setError('Enter a budget of at least $200 USD.');
      setStep(1);
      return false;
    }
    setError(null);
    return true;
  };

  const goNext = () => {
    if (!validateTrip(step)) return;
    setStep((current) => Math.min(current + 1, steps.length - 1));
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-trip-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !pendingRequest.current) onClose();
        if (event.key !== 'Tab') return;
        const controls = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input, select, textarea, a[href]',
        );
        if (!controls?.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === dialogRef.current)
        ) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#191717]/55 p-3 sm:p-6"
    >
      <div className="my-auto w-full max-w-2xl overflow-hidden rounded-[24px] bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#eeeae6] px-6 py-5 sm:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#e73557]">
              Let's make it yours
            </p>
            <h2
              id="plan-trip-title"
              className="mt-1 font-display text-xl font-bold"
            >
              Plan your trip
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close"
            className="rounded-full p-2 text-[#777] hover:bg-[#f5f3f1]"
          >
            <X size={20} />
          </button>
        </div>
        <div className="px-6 pt-6 sm:px-8">
          <div className="flex justify-between text-xs font-semibold text-[#888]">
            <span>
              Step {step + 1} of {steps.length}
            </span>
            <span>{steps[step]}</span>
          </div>
          <div className="mt-3 flex gap-1.5" aria-hidden="true">
            {steps.map((name, index) => (
              <div
                key={name}
                className={`h-1 flex-1 rounded-full ${index <= step ? 'bg-[#ff385c]' : 'bg-[#eeeae6]'}`}
              />
            ))}
          </div>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (step < 3) goNext();
            else void handleGenerateWithAI(event);
          }}
          className="max-h-[70vh] overflow-y-auto px-6 pb-6 pt-7 sm:px-8"
        >
          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl bg-[#fff0f2] px-4 py-3 text-sm text-[#a32039]"
            >
              {error}
            </div>
          )}
          {step === 0 && (
            <div className="space-y-5">
              <div>
                <h3 className="font-display text-2xl font-bold">
                  Where are you headed?
                </h3>
                <p className="mt-2 text-sm text-[#777]">
                  Start with the places and dates you have in mind.
                </p>
              </div>
              <label className={labelClass}>
                Destination or destinations
                <input
                  className={inputClass}
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="e.g. Kyoto and Osaka, Japan"
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>
                  Departure date
                  <input
                    type="date"
                    className={inputClass}
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </label>
                <label className={labelClass}>
                  Return date
                  <input
                    type="date"
                    className={inputClass}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </label>
              </div>
            </div>
          )}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h3 className="font-display text-2xl font-bold">
                  Who’s coming along?
                </h3>
                <p className="mt-2 text-sm text-[#777]">
                  Tell us about your crew and your trip budget.
                </p>
              </div>
              <label className={labelClass}>
                Traveler names{' '}
                <span className="font-normal text-[#888]">
                  (optional, separated by commas)
                </span>
                <input
                  className={inputClass}
                  value={travelersText}
                  onChange={(e) => setTravelersText(e.target.value)}
                  placeholder="e.g. Alex, Sam"
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>
                  Total budget in USD
                  <input
                    type="number"
                    min="200"
                    className={inputClass}
                    value={budgetCapUsd}
                    onChange={(e) => setBudgetCapUsd(e.target.value)}
                  />
                </label>
                <label className={labelClass}>
                  Display currency
                  <select
                    className={inputClass}
                    value={currency}
                    onChange={(e) =>
                      setCurrency(e.target.value as CurrencyCode)
                    }
                  >
                    {['USD', 'MYR', 'INR', 'EUR', 'GBP', 'SGD'].map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}
          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h3 className="font-display text-2xl font-bold">
                  Make it your kind of trip.
                </h3>
                <p className="mt-2 text-sm text-[#777]">
                  Your interests and travel style help shape the plan.
                </p>
              </div>
              <label className={labelClass}>
                What do you love doing?
                <input
                  className={inputClass}
                  value={styleVibe}
                  onChange={(e) => setStyleVibe(e.target.value)}
                  placeholder="e.g. local food, galleries, easy hikes"
                />
              </label>
              <fieldset>
                <legend className={labelClass}>Outfit style</legend>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {['Relaxed', 'Elevated', 'Active'].map((choice) => (
                    <button
                      type="button"
                      key={choice}
                      aria-pressed={fashionStyle === choice}
                      onClick={() => setFashionStyle(choice)}
                      className={`rounded-xl border px-2 py-3 text-sm font-semibold ${fashionStyle === choice ? 'border-[#ff385c] bg-[#fff0f2] text-[#d8274a]' : 'border-[#e7e4e1] text-[#555]'}`}
                    >
                      {choice}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className={labelClass}>Luggage</legend>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {['Carry-on', 'Checked bag'].map((choice) => (
                    <button
                      type="button"
                      key={choice}
                      aria-pressed={bagLimit === choice}
                      onClick={() => setBagLimit(choice)}
                      className={`rounded-xl border px-3 py-3 text-sm font-semibold ${bagLimit === choice ? 'border-[#ff385c] bg-[#fff0f2] text-[#d8274a]' : 'border-[#e7e4e1] text-[#555]'}`}
                    >
                      {choice}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          )}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h3 className="font-display text-2xl font-bold">
                  Ready for takeoff?
                </h3>
                <p className="mt-2 text-sm text-[#777]">
                  Review your details before creating your trip.
                </p>
              </div>
              <dl className="divide-y divide-[#eeeae6] rounded-2xl bg-[#faf9f7] px-5">
                {[
                  ['Destination', destination],
                  ['Dates', `${startDate} – ${endDate}`],
                  ['Travelers', travelers.join(', ') || 'Traveler'],
                  ['Budget', `$${budgetCapUsd} USD · display ${currency}`],
                  ['Interests', styleVibe || 'Open to ideas'],
                  ['Style & luggage', `${fashionStyle} · ${bagLimit}`],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-4 py-3 text-sm"
                  >
                    <dt className="text-[#777]">{label}</dt>
                    <dd className="text-right font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs leading-5 text-[#888]">
                Generate an itinerary with AI, or create a starter trip to edit
                yourself.
              </p>
            </div>
          )}
          <div className="sticky bottom-[-24px] mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#eeeae6] bg-white py-4">
            <button
              type="button"
              onClick={() => {
                if (step === 0) onClose();
                else {
                  setStep(step - 1);
                  setError(null);
                }
              }}
              disabled={loading}
              className="rounded-full px-3 py-3 text-sm font-semibold text-[#555] hover:bg-[#f5f3f1]"
            >
              ← {step === 0 ? 'Cancel' : 'Back'}
            </button>
            <div className="flex flex-wrap gap-2">
              {step === 3 && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleCreateBlankTrip}
                  className="rounded-full border border-[#dedbd8] px-5 py-3 text-sm font-semibold hover:bg-[#f5f3f1]"
                >
                  Create starter trip
                </button>
              )}
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-full bg-[#ff385c] px-6 py-3 text-sm font-bold text-white hover:bg-[#e03050] disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Creating your
                    trip
                  </>
                ) : step === 3 ? (
                  <>
                    <Sparkles size={16} /> Generate with AI
                  </>
                ) : (
                  <>Continue →</>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
