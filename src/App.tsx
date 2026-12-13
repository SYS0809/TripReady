import React, { useEffect, useMemo, useState } from 'react';
import { MALAYSIA_TRIP } from './data/malaysiaTrip';
import type {
  AIStylistSuggestion,
  BookingItem,
  BookingStatus,
  BudgetExpense,
  CurrencyCode,
  ItineraryStop,
  PackingItem,
  Trip,
  WorkspaceSection,
} from './types/trip';
import {
  calculateBudgetSummary,
  calculateReadinessScore,
  forkTrip,
  moveStopToDay,
  reorderStopInDay,
  toggleShoppingItemPurchased,
} from './utils/tripLogic';
import { TopHeader } from './components/TopHeader';
import { LeftNavRail } from './components/LeftNavRail';
import { TripMapPanel } from './components/TripMapPanel';
import { OverviewView } from './components/OverviewView';
import { ItineraryView } from './components/ItineraryView';
import { OutfitsPackingView } from './components/OutfitsPackingView';
import { BookingsDocsView } from './components/BookingsDocsView';
import { BudgetView } from './components/BudgetView';
import { ShareableGuideView } from './components/ShareableGuideView';
import { PlanTripModal } from './components/PlanTripModal';
import { AIStylistDrawer } from './components/AIStylistDrawer';
import { HomePage } from './components/HomePage';
import { setWardrobeChoice, toggleWardrobePacked } from './utils/wardrobe';
import { resolveTravelerOutfit } from './utils/outfitProfiles';

const STORAGE_KEY = 'tripready_trips_v1';

function readUrlParams(): { tripSlug: string | null; isShare: boolean } {
  if (typeof window === 'undefined') return { tripSlug: null, isShare: false };
  const params = new URLSearchParams(window.location.search);
  return {
    tripSlug: params.get('trip'),
    isShare: params.get('view') === 'share',
  };
}

export default function App() {
  const [trips, setTrips] = useState<Trip[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return [MALAYSIA_TRIP];
  });

  const initialUrl = readUrlParams();
  const [activeTripId, setActiveTripId] = useState<string>(() => {
    if (initialUrl.tripSlug) {
      return initialUrl.tripSlug;
    }
    return MALAYSIA_TRIP.id;
  });
  const [isShareMode, setIsShareMode] = useState<boolean>(initialUrl.isShare);
  const [activeSection, setActiveSection] =
    useState<WorkspaceSection>('overview');
  const [activeDayNumber, setActiveDayNumber] = useState<number | null>(null);
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);

  const [newTripModalOpen, setNewTripModalOpen] = useState(false);
  const [showHome, setShowHome] = useState(
    !initialUrl.tripSlug && !initialUrl.isShare,
  );
  const [stylistOpen, setStylistOpen] = useState(false);
  const [stylistDayNumber, setStylistDayNumber] = useState<number>(2);
  const [stylistTravelerId, setStylistTravelerId] = useState<string | null>(null);

  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '',
  );
  const [mapsConfigReady, setMapsConfigReady] = useState<boolean>(() =>
    Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY),
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [mapsAuthError, setMapsAuthError] = useState(false);

  // Listen for Google Maps Platform Demo Key quota & auth failure events
  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    const onAuth = () => setMapsAuthError(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    window.addEventListener('gmp-auth-error', onAuth);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuota);
      window.removeEventListener('gmp-auth-error', onAuth);
    };
  }, []);

  // Fetch fallback Maps key from server if not bundled in VITE_GOOGLE_MAPS_API_KEY
  useEffect(() => {
    if (mapsApiKey) {
      setMapsConfigReady(true);
      return;
    }
    fetch('/api/maps-config')
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: Record<string, any>) => {
        if (d?.mapsApiKey) setMapsApiKey(String(d.mapsApiKey));
      })
      .catch(() => {})
      .finally(() => {
        setMapsConfigReady(true);
      });
  }, [mapsApiKey]);

  // Sync URL popstate for ?trip=...&view=share
  useEffect(() => {
    const onPop = () => {
      const { tripSlug, isShare } = readUrlParams();
      if (tripSlug) setActiveTripId(tripSlug);
      setShowHome(!tripSlug && !isShare);
      setActiveDayNumber(null);
      setSelectedStopId(null);
      setIsShareMode(isShare);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Persist trips
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
    } catch {
      // ignore storage errors
    }
  }, [trips]);

  const activeTrip = useMemo(
    () =>
      trips.find((t) => t.id === activeTripId || t.slug === activeTripId) ??
      trips[0],
    [trips, activeTripId],
  );

  const readiness = useMemo(
    () => calculateReadinessScore(activeTrip),
    [activeTrip],
  );

  const budget = useMemo(
    () => calculateBudgetSummary(activeTrip),
    [activeTrip],
  );

  const updateActiveTrip = (updater: (prev: Trip) => Trip) => {
    setTrips((prevTrips) =>
      prevTrips.map((t) => (t.id === activeTrip.id ? updater(t) : t)),
    );
  };

  const handleExitShareMode = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('view');
    window.history.pushState({}, '', url.toString());
    setIsShareMode(false);
  };

  const handleForkTrip = () => {
    const forked = forkTrip(activeTrip);
    setTrips((prev) => [forked, ...prev]);
    setActiveTripId(forked.id);
    handleExitShareMode();
    setShowHome(false);
    setActiveSection('overview');
  };

  const handleOpenTrip = (id: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('trip', id);
    url.searchParams.delete('view');
    url.hash = '';
    window.history.pushState({}, '', url.toString());
    setActiveTripId(id);
    setActiveDayNumber(null);
    setSelectedStopId(null);
    setActiveSection('overview');
    setShowHome(false);
  };

  const handleCreateTrip = (newTrip: Trip) => {
    setTrips((prev) => [newTrip, ...prev]);
    handleOpenTrip(newTrip.id);
  };

  const handleApplyOutfitPatch = (
    dayNumber: number,
    patch: NonNullable<AIStylistSuggestion['outfitPatch']>,
  ) => {
    updateActiveTrip((prev) => {
      const dayId = prev.days.find((day) => day.dayNumber === dayNumber)?.id;
      if (stylistTravelerId && dayId) return {
        ...prev,
        outfitOverrides: {
          ...prev.outfitOverrides,
          [stylistTravelerId]: {
            ...prev.outfitOverrides?.[stylistTravelerId],
            [dayId]: { ...prev.outfitOverrides?.[stylistTravelerId]?.[dayId], ...patch },
          },
        },
      };
      return {
        ...prev,
        sharedOutfitOverrides: dayId ? {
          ...prev.sharedOutfitOverrides,
          [dayId]: { ...prev.sharedOutfitOverrides?.[dayId], ...patch },
        } : prev.sharedOutfitOverrides,
        outfitOverrides: dayId && prev.outfitOverrides ? Object.fromEntries(
          Object.entries(prev.outfitOverrides).map(([traveler, days]) => [traveler, {
            ...days,
            ...(days[dayId] ? { [dayId]: Object.fromEntries(
              Object.entries(days[dayId]).filter(([field]) => !(field in patch)),
            ) } : {}),
          }]),
        ) : prev.outfitOverrides,
        days: prev.days.map((d) => d.dayNumber === dayNumber
          ? { ...d, outfit: { ...d.outfit, ...patch } }
          : d),
      };
    });
  };

  const handleAddGearSuggestion = (sug: AIStylistSuggestion) => {
    if (!sug.gearItem) return;
    const gear = sug.gearItem;
    const idSuffix = Date.now().toString().slice(-5);
    updateActiveTrip((prev) => ({
      ...prev,
      shoppingItems: [
        {
          id: `sh-ai-${idSuffix}`,
          name: gear.name,
          retailer: gear.retailer,
          priceUsd: gear.priceUsd,
          linkedDayNumber: sug.dayNumber,
          assignee: 'Shared',
          purchased: false,
          productNote: gear.productNote || sug.rationale,
        },
        ...prev.shoppingItems,
      ],
      packingItems: [
        {
          id: `pk-ai-${idSuffix}`,
          name: gear.name,
          category: gear.category,
          quantity: 1,
          assignee: 'Shared',
          packed: false,
          linkedDayNumber: sug.dayNumber,
        },
        ...prev.packingItems,
      ],
    }));
  };

  // Standalone Shareable Airbnb Guidebook Mode (?trip=...&view=share)
  if (isShareMode) {
    return (
      <div className="min-h-screen bg-white text-[#222222]">
        <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 print-full">
          <ShareableGuideView
            trip={activeTrip}
            readiness={readiness}
            budget={budget}
            isStandaloneShareMode={true}
            onForkTrip={handleForkTrip}
            onExitShareMode={handleExitShareMode}
          />
        </main>
      </div>
    );
  }

  if (showHome) {
    return (
      <>
        <HomePage
          trips={trips}
          onOpenTrip={handleOpenTrip}
          onPlanTrip={() => setNewTripModalOpen(true)}
        />
        <PlanTripModal
          isOpen={newTripModalOpen}
          onClose={() => setNewTripModalOpen(false)}
          onCreateTrip={handleCreateTrip}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-white text-[#222222] lg:overflow-hidden">
      {/* Demo Key Quota or Auth Banner (if triggered) */}
      {activeSection !== 'outfits' && mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {activeSection !== 'outfits' && !mapsQuotaExceeded && mapsAuthError && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps failed to authorize this domain or key. Ensure your{' '}
            <span className="font-semibold">GOOGLE_MAPS_API_KEY</span> allows
            this site&apos;s HTTP referrer in Google Cloud Console.
          </span>
        </div>
      )}

      <TopHeader
        onGoHome={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('trip');
          url.searchParams.delete('view');
          url.hash = '';
          window.history.pushState({}, '', url.toString());
          setNewTripModalOpen(false);
          setStylistOpen(false);
          setShowHome(true);
        }}
        trips={trips}
        activeTrip={activeTrip}
        readiness={readiness}
        onSelectTrip={handleOpenTrip}
        onNavigateSection={(sec) => setActiveSection(sec)}
        onOpenNewTripModal={() => setNewTripModalOpen(true)}
      />

      {/* Main Split-Screen Workspace */}
      <div className="flex-1 flex min-h-0">
        <LeftNavRail
          activeSection={activeSection}
          onSelectSection={(sec) => setActiveSection(sec)}
          onOpenStylist={() => { setStylistTravelerId(null); setStylistOpen(true); }}
        />

        {/* Desktop 58% Left Scrollable Workspace + 42% Right Sticky Google Map */}
        <div className="flex-1 flex flex-col lg:flex-row min-w-0 min-h-0">
          <main
            className={`w-full ${activeSection === 'outfits' ? '' : 'lg:w-[58%]'} lg:h-full lg:overflow-y-auto workspace-scroll px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10`}
          >
            {activeSection === 'overview' && (
              <OverviewView
                trip={activeTrip}
                readiness={readiness}
                budget={budget}
                onNavigateSection={setActiveSection}
                onFocusDayOnMap={(dayNum) => {
                  setActiveDayNumber(dayNum);
                  setSelectedStopId(null);
                }}
                onOpenStylist={() => { setStylistTravelerId(null); setStylistOpen(true); }}
              />
            )}

            {activeSection === 'itinerary' && (
              <ItineraryView
                days={activeTrip.days}
                bookings={activeTrip.bookings}
                displayCurrency={activeTrip.displayCurrency}
                selectedStopId={selectedStopId}
                activeDayNumber={activeDayNumber}
                onSelectStop={(stopId, dayNum) => {
                  setSelectedStopId(stopId);
                  setActiveDayNumber(dayNum);
                }}
                onFocusDayOnMap={(dayNum) => {
                  setActiveDayNumber(dayNum);
                  setSelectedStopId(null);
                }}
                onReorderStop={(dayIdx, stopId, dir) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    days: reorderStopInDay(prev.days, dayIdx, stopId, dir),
                  }))
                }
                onMoveStopToDay={(fromIdx, stopId, toIdx) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    days: moveStopToDay(prev.days, fromIdx, stopId, toIdx),
                  }))
                }
                onAddStop={(dayIdx, stopData: Omit<ItineraryStop, 'id'>) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    days: prev.days.map((d, idx) =>
                      idx === dayIdx
                        ? {
                            ...d,
                            stops: [
                              ...d.stops,
                              { ...stopData, id: `stop-custom-${Date.now()}` },
                            ],
                          }
                        : d,
                    ),
                  }))
                }
                onDeleteStop={(dayIdx, stopId) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    days: prev.days.map((d, idx) =>
                      idx === dayIdx
                        ? {
                            ...d,
                            stops: d.stops.filter((s) => s.id !== stopId),
                          }
                        : d,
                    ),
                  }))
                }
                onJumpToBookings={setActiveSection}
              />
            )}

            {activeSection === 'outfits' && (
              <OutfitsPackingView
                trip={activeTrip}
                onSetOutfitProfile={(travelerId, profile) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    outfitProfiles: profile
                      ? { ...prev.outfitProfiles, [travelerId]: profile }
                      : Object.fromEntries(Object.entries(prev.outfitProfiles ?? {}).filter(([id]) => id !== travelerId)),
                  }))
                }
                onSetOutfitStyle={(travelerId, style) =>
                  updateActiveTrip((prev) => ({ ...prev, outfitStyles: { ...prev.outfitStyles, [travelerId]: style } }))
                }
                onSetWardrobeChoice={(travelerId, piece, status) =>
                  updateActiveTrip((prev) => setWardrobeChoice(prev, travelerId, piece, status))
                }
                onToggleWardrobePacked={(travelerId, key) =>
                  updateActiveTrip((prev) => toggleWardrobePacked(prev, travelerId, key))
                }
                onToggleOutfitFinalized={(dayId) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    days: prev.days.map((d) =>
                      d.id === dayId
                        ? {
                            ...d,
                            outfit: {
                              ...d.outfit,
                              finalized: !d.outfit.finalized,
                            },
                          }
                        : d,
                    ),
                  }))
                }
                onTogglePackingItem={(itemId) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    packingItems: prev.packingItems.map((p) =>
                      p.id === itemId ? { ...p, packed: !p.packed } : p,
                    ),
                  }))
                }
                onUpdatePackingQty={(itemId, delta) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    packingItems: prev.packingItems.map((p) =>
                      p.id === itemId
                        ? { ...p, quantity: Math.max(1, p.quantity + delta) }
                        : p,
                    ),
                  }))
                }
                onAddPackingItem={(item: Omit<PackingItem, 'id'>) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    packingItems: [
                      { ...item, id: `pk-custom-${Date.now()}` },
                      ...prev.packingItems,
                    ],
                  }))
                }
                onToggleShoppingPurchased={(shoppingId) =>
                  updateActiveTrip((prev) =>
                    toggleShoppingItemPurchased(prev, shoppingId),
                  )
                }
                onOpenStylistForDay={(dayNum, travelerId) => {
                  setStylistTravelerId(travelerId ?? null);
                  setStylistDayNumber(dayNum);
                  setStylistOpen(true);
                }}
              />
            )}

            {activeSection === 'bookings' && (
              <BookingsDocsView
                trip={activeTrip}
                readiness={readiness}
                onUpdateBookingStatus={(bookingId, status: BookingStatus) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    bookings: prev.bookings.map((b) =>
                      b.id === bookingId ? { ...b, status } : b,
                    ),
                  }))
                }
                onAddBooking={(booking: Omit<BookingItem, 'id'>) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    bookings: [
                      { ...booking, id: `bk-custom-${Date.now()}` },
                      ...prev.bookings,
                    ],
                  }))
                }
                onToggleDocument={(docId) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    documents: prev.documents.map((d) =>
                      d.id === docId ? { ...d, completed: !d.completed } : d,
                    ),
                  }))
                }
              />
            )}

            {activeSection === 'budget' && (
              <BudgetView
                trip={activeTrip}
                budget={budget}
                onChangeCurrency={(currency: CurrencyCode) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    displayCurrency: currency,
                  }))
                }
                onUpdateBudgetCap={(capUsd) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    budgetCapUsd: capUsd,
                  }))
                }
                onAddExpense={(exp: Omit<BudgetExpense, 'id'>) =>
                  updateActiveTrip((prev) => ({
                    ...prev,
                    expenses: [
                      { ...exp, id: `exp-custom-${Date.now()}` },
                      ...prev.expenses,
                    ],
                  }))
                }
              />
            )}

            {activeSection === 'share' && (
              <ShareableGuideView
                trip={activeTrip}
                readiness={readiness}
                budget={budget}
                onForkTrip={handleForkTrip}
              />
            )}
          </main>

          {/* Right 42% Sticky Interactive Google Map */}
          <aside
            className={`no-print ${activeSection === 'outfits' ? 'hidden' : ''} w-full lg:w-[42%] h-[380px] lg:h-full shrink-0`}
          >
            <TripMapPanel
              mapsApiKey={mapsApiKey}
              mapsConfigReady={mapsConfigReady}
              mapsAuthError={mapsAuthError}
              days={activeTrip.days}
              activeDayNumber={activeDayNumber}
              selectedStopId={selectedStopId}
              onSelectDayFilter={(dayNum) => {
                setActiveDayNumber(dayNum);
                setSelectedStopId(null);
              }}
              onSelectStop={(stopId, dayNum) => {
                setSelectedStopId(stopId);
                setActiveDayNumber(dayNum);
              }}
            />
          </aside>
        </div>
      </div>

      <PlanTripModal
        isOpen={newTripModalOpen}
        onClose={() => setNewTripModalOpen(false)}
        onCreateTrip={handleCreateTrip}
      />

      <AIStylistDrawer
        isOpen={stylistOpen}
        trip={stylistTravelerId ? { ...activeTrip, days: activeTrip.days.map((day) => ({ ...day, outfit: resolveTravelerOutfit(activeTrip, day, stylistTravelerId) })) } : activeTrip}
        selectedDayNumber={stylistDayNumber}
        onSelectDayNumber={setStylistDayNumber}
        onClose={() => setStylistOpen(false)}
        onApplyOutfitPatch={handleApplyOutfitPatch}
        onAddGearSuggestion={handleAddGearSuggestion}
      />
    </div>
  );
}
