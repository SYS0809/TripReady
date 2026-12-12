import React, { useState, useRef, useEffect } from 'react';
import { Plus, ChevronDown, Check, Sparkles } from 'lucide-react';
import type { Trip, ReadinessBreakdown, WorkspaceSection } from '../types/trip';
import { formatDateRange } from '../utils/tripLogic';

interface TopHeaderProps {
  onGoHome: () => void;
  trips: Trip[];
  activeTrip: Trip;
  readiness: ReadinessBreakdown;
  onSelectTrip: (tripId: string) => void;
  onNavigateSection: (section: WorkspaceSection) => void;
  onOpenNewTripModal: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  onGoHome,
  trips,
  activeTrip,
  readiness,
  onSelectTrip,
  onNavigateSection,
  onOpenNewTripModal,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  return (
    <header className="no-print sticky top-0 z-40 h-16 bg-white border-b border-[#EBEBEB] px-4 lg:px-6 flex items-center justify-between gap-4">
      {/* Zone 1: Brand Wordmark */}
      <button
        type="button"
        onClick={onGoHome}
        className="flex items-center gap-2.5 text-left shrink-0 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#222222] rounded-lg"
      >
        <span className="w-9 h-9 rounded-xl bg-[#FF385C] text-white flex items-center justify-center" aria-hidden="true">
          <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
            <path d="M8 23.5c3.5-5.5 6.3-8.2 10-8.2s6.5 2.7 10 8.2" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M13 23.5l5-8.2 5 8.2" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="18" cy="10.5" r="2.2" fill="currentColor" />
            <path d="M10.5 27h15" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
          </svg>
        </span>
        <span className="font-display text-[19px] font-bold tracking-tight text-[#222222]">
          TripReady
        </span>
      </button>

      {/* Zone 2: Centered Interactive Trip Summary Pill */}
      <div className="relative flex-1 flex justify-center min-w-0 overflow-visible" ref={popoverRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-label="Trip summary and switcher"
          className="group flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full border border-[#EBEBEB] bg-white hover:shadow-md transition-shadow duration-150 max-w-full min-w-0 overflow-hidden focus-visible:outline-2 focus-visible:outline-[#222222]"
        >
          <span className="text-xs sm:text-sm font-semibold text-[#222222] truncate max-w-[90px] sm:max-w-[200px] lg:max-w-[270px]">
            {activeTrip.destination}
          </span>
          <span className="hidden sm:inline text-[#DDDDDD] shrink-0" aria-hidden="true">
            |
          </span>
          <span className="hidden sm:inline text-sm text-[#717171] whitespace-nowrap shrink-0">
            {formatDateRange(activeTrip.startDate, activeTrip.endDate)}
          </span>
          <span className="hidden md:inline text-[#DDDDDD] shrink-0" aria-hidden="true">
            |
          </span>
          <span className="hidden md:inline text-sm text-[#717171] whitespace-nowrap shrink-0">
            {activeTrip.companions.length} travelers
          </span>
          <span className="text-[#DDDDDD] shrink-0" aria-hidden="true">
            |
          </span>
          <span className="font-mono-tabular text-xs font-semibold text-[#FF385C] whitespace-nowrap shrink-0">
            {readiness.total}% <span className="hidden sm:inline">ready</span>
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-[#717171] shrink-0 transition-transform duration-150 group-hover:text-[#222222]" />
        </button>

        {menuOpen && (
          <div
            role="dialog"
            aria-label="Trip Switcher and Readiness Summary"
            className="absolute top-full mt-2 w-[310px] sm:w-[380px] bg-white border border-[#EBEBEB] rounded-2xl shadow-xl p-4 z-50"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EBEBEB]">
              <div>
                <p className="text-xs font-medium text-[#717171]">Readiness Score</p>
                <p className="font-display text-lg font-bold text-[#222222] tabular-nums">
                  {readiness.total}% Prepared
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigateSection('bookings');
                }}
                className="text-xs font-semibold text-[#FF385C] hover:underline whitespace-nowrap shrink-0"
              >
                Review Docs &amp; Bookings
              </button>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2 py-3 text-xs border-b border-[#EBEBEB]">
              <div className="flex items-center justify-between">
                <span className="text-[#717171]">Documents</span>
                <span className="font-mono-tabular font-semibold text-[#222222]">
                  {readiness.docsDone}/{readiness.docsTotal}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#717171]">Bookings</span>
                <span className="font-mono-tabular font-semibold text-[#222222]">
                  {readiness.bookingsDone}/{readiness.bookingsTotal}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#717171]">Packing</span>
                <span className="font-mono-tabular font-semibold text-[#222222]">
                  {readiness.packingDone}/{readiness.packingTotal}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#717171]">Outfits</span>
                <span className="font-mono-tabular font-semibold text-[#222222]">
                  {readiness.outfitsDone}/{readiness.outfitsTotal}
                </span>
              </div>
            </div>

            <div className="pt-3">
              <p className="text-xs font-medium text-[#717171] mb-2">Your Trips</p>
              <div className="space-y-1 max-h-44 overflow-y-auto">
                {trips.map((t) => {
                  const isActive = t.id === activeTrip.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        onSelectTrip(t.id);
                        setMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left transition-colors ${
                        isActive
                          ? 'bg-[#F7F7F7] text-[#222222]'
                          : 'hover:bg-[#F7F7F7]/70 text-[#222222]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{t.title}</p>
                        <p className="text-xs text-[#717171] truncate">
                          {t.destination} · {formatDateRange(t.startDate, t.endDate)}
                        </p>
                      </div>
                      {isActive && <Check className="w-4 h-4 text-[#FF385C] shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenNewTripModal();
                }}
                className="mt-3 w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-[#EBEBEB] text-xs font-semibold text-[#222222] hover:bg-[#F7F7F7] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FF385C]" />
                Generate Another Trip with AI
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Zone 3: Single Primary Action */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onOpenNewTripModal}
          aria-label="Plan New Trip"
          className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#FF385C] hover:bg-[#E03050] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF385C]"
        >
          <Plus className="w-4 h-4 stroke-[2.25]" />
          <span className="hidden sm:inline">Plan New Trip</span>
          <span className="sm:hidden">New Trip</span>
        </button>
      </div>
    </header>
  );
};
