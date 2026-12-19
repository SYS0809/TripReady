import React from 'react';
import {
  ArrowRight,
  Calendar,
  MapPin,
  Shirt,
  FileCheck2,
  Wallet,
  Sparkles,
  Sun,
  CloudRain,
  Wind,
} from 'lucide-react';
import type {
  BudgetSummary,
  ReadinessBreakdown,
  Trip,
  WorkspaceSection,
} from '../types/trip';
import { formatDateRange, formatMoney } from '../utils/tripLogic';
import { TripImage } from './TripImage';
import { cityPlace, dayPhotoCandidates } from '../utils/placeReference';

interface OverviewViewProps {
  trip: Trip;
  readiness: ReadinessBreakdown;
  budget: BudgetSummary;
  onNavigateSection: (section: WorkspaceSection) => void;
  onFocusDayOnMap: (dayNumber: number) => void;
  onOpenStylist: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  trip,
  readiness,
  budget,
  onNavigateSection,
  onFocusDayOnMap,
  onOpenStylist,
}) => {
  const dayPhotos = React.useMemo(() => dayPhotoCandidates(trip.days), [trip.days]);
  return (
    <div className="space-y-8 pb-12">
      {/* Editorial Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-[#EBEBEB] bg-[#F7F7F7]">
        <div className="aspect-[4/3] sm:aspect-[16/9] w-full relative">
          <TripImage
            src={trip.coverImageUrl}
            place={cityPlace(trip.days[0])}
            alt={`${trip.destination} editorial cover`}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
          <div className="absolute bottom-0 inset-x-0 p-5 sm:p-7 text-white">
            <p className="text-xs font-medium text-white/85">
              {trip.destination} · {formatDateRange(trip.startDate, trip.endDate)} ·{' '}
              {trip.days.length} Days · {trip.companions.length} Travelers
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight mt-1 [text-wrap:balance]">
              {trip.title}
            </h1>
            <p className="text-sm text-white/85 mt-1.5 max-w-xl">
              {trip.styleVibe}
            </p>
          </div>
        </div>
      </section>

      {/* Readiness Score + Companions Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 border border-[#EBEBEB] rounded-2xl p-5 bg-white flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#717171]">Trip Readiness Score</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="font-display text-3xl font-bold text-[#222222] tabular-nums">
                  {readiness.total}%
                </span>
                <span className="text-xs text-[#717171]">
                  {readiness.total >= 80
                    ? 'Ready for takeoff'
                    : 'Action items remaining before departure'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('bookings')}
              className="text-xs font-semibold text-[#FF385C] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Finish checklist
            </button>
          </div>

          <div className="w-full h-2 rounded-full bg-[#F7F7F7] overflow-hidden mt-4">
            <div
              className="h-full rounded-full bg-[#FF385C] transition-all duration-300"
              style={{ width: `${readiness.total}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-[#EBEBEB]">
            <button
              type="button"
              onClick={() => onNavigateSection('bookings')}
              className="text-left group cursor-pointer"
            >
              <p className="text-xs text-[#717171] group-hover:text-[#222222]">Documents</p>
              <p className="font-mono-tabular text-sm font-semibold text-[#222222] mt-0.5">
                {readiness.docsDone}/{readiness.docsTotal}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('bookings')}
              className="text-left group cursor-pointer"
            >
              <p className="text-xs text-[#717171] group-hover:text-[#222222]">Bookings</p>
              <p className="font-mono-tabular text-sm font-semibold text-[#222222] mt-0.5">
                {readiness.bookingsDone}/{readiness.bookingsTotal}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('outfits')}
              className="text-left group cursor-pointer"
            >
              <p className="text-xs text-[#717171] group-hover:text-[#222222]">Packing</p>
              <p className="font-mono-tabular text-sm font-semibold text-[#222222] mt-0.5">
                {readiness.packingDone}/{readiness.packingTotal}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('outfits')}
              className="text-left group cursor-pointer"
            >
              <p className="text-xs text-[#717171] group-hover:text-[#222222]">Outfits</p>
              <p className="font-mono-tabular text-sm font-semibold text-[#222222] mt-0.5">
                {readiness.outfitsDone}/{readiness.outfitsTotal}
              </p>
            </button>
          </div>
        </div>

        {/* Companions & Budget Snapshot */}
        <div className="lg:col-span-5 border border-[#EBEBEB] rounded-2xl p-5 bg-[#F7F7F7] flex flex-col justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#717171]">Travel Crew</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 mt-3">
              {trip.companions.map((comp) => (
                <div key={comp.id} className="flex items-center gap-2">
                  <span
                    className="w-8 h-8 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: comp.avatarColor }}
                  >
                    {comp.initials}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#222222] leading-tight">
                      {comp.name}
                    </p>
                    <p className="text-[11px] text-[#717171] leading-tight">
                      {comp.role}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[#EBEBEB] flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-[#717171]">Actual / Budget Cap</p>
              <p className="font-mono-tabular text-base font-bold text-[#222222] mt-0.5">
                {formatMoney(budget.totalActualUsd, trip.displayCurrency)}{' '}
                <span className="text-xs font-normal text-[#717171]">
                  / {formatMoney(budget.budgetCapUsd, trip.displayCurrency)}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('budget')}
              className="text-xs font-semibold text-[#222222] hover:text-[#FF385C] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Split &amp; Ledger <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Quick Action Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigateSection('itinerary')}
          className="flex items-center gap-3 p-3.5 rounded-2xl border border-[#EBEBEB] bg-white hover:bg-[#F7F7F7] transition-colors text-left cursor-pointer"
        >
          <MapPin className="w-4 h-4 text-[#FF385C] shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#222222]">Day Builder</p>
            <p className="text-xs text-[#717171] truncate">{trip.days.length} days mapped</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('outfits')}
          className="flex items-center gap-3 p-3.5 rounded-2xl border border-[#EBEBEB] bg-white hover:bg-[#F7F7F7] transition-colors text-left cursor-pointer"
        >
          <Shirt className="w-4 h-4 text-[#222222] shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#222222]">Wardrobe &amp; Gear</p>
            <p className="text-xs text-[#717171] truncate">
              {trip.shoppingItems.filter((s) => !s.purchased).length} items to buy
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenStylist}
          className="flex items-center gap-3 p-3.5 rounded-2xl border border-[#EBEBEB] bg-white hover:bg-[#F7F7F7] transition-colors text-left cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-[#FF385C] shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#222222]">AI Stylist</p>
            <p className="text-xs text-[#717171] truncate">Rain &amp; dress-code swaps</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('share')}
          className="flex items-center gap-3 p-3.5 rounded-2xl border border-[#EBEBEB] bg-white hover:bg-[#F7F7F7] transition-colors text-left cursor-pointer"
        >
          <FileCheck2 className="w-4 h-4 text-[#222222] shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#222222]">Public Guide</p>
            <p className="text-xs text-[#717171] truncate">Share or print PDF</p>
          </div>
        </button>
      </section>

      {/* Route Chapter Cards (4:3 Editorial Grid) */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#222222]">
              Route Chapters &amp; Daily Weather
            </h2>
            <p className="text-sm text-[#717171]">
              Select any day to focus its pins on the map or inspect its itinerary.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('itinerary')}
            className="text-sm font-semibold text-[#222222] hover:text-[#FF385C] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Itinerary <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {trip.days.map((day, index) => {
            const WeatherIcon =
              day.weather.condition === 'Tropical Showers'
                ? CloudRain
                : day.weather.condition === 'Breezy'
                  ? Wind
                  : Sun;
            return (
              <div
                key={day.id}
                className="group border border-[#EBEBEB] rounded-2xl overflow-hidden bg-white hover:shadow-md transition-shadow duration-150 flex flex-col"
              >
                <div className="aspect-[4/3] w-full relative overflow-hidden bg-[#F7F7F7]">
                  <TripImage
                    src={day.heroImageUrl}
                    key={JSON.stringify(dayPhotos[index])}
                    dayPlaces={dayPhotos[index]}
                    alt={`${day.city} Day ${day.dayNumber}`}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-[#222222] text-xs font-semibold shadow-sm flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: day.color }}
                    />
                    Day {day.dayNumber}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#717171]">
                      <span>{day.city}</span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular">
                        <WeatherIcon className="w-3.5 h-3.5" />
                        {day.weather.forecastAvailable === false ? "Forecast not checked" : `${day.weather.highC}°C`}
                      </span>
                    </div>
                    <h3 className="font-display text-sm font-bold text-[#222222] mt-1 leading-snug">
                      {day.headline}
                    </h3>
                    <p className="text-xs text-[#717171] mt-1">
                      {day.stops.length} stops · {day.outfit.finalized ? 'Outfit finalized' : 'Outfit draft'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t border-[#EBEBEB]">
                    <button
                      type="button"
                      onClick={() => onFocusDayOnMap(day.dayNumber)}
                      className="text-xs font-semibold text-[#FF385C] hover:underline cursor-pointer"
                    >
                      Focus on map
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onFocusDayOnMap(day.dayNumber);
                        onNavigateSection('itinerary');
                      }}
                      className="text-xs font-medium text-[#222222] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Calendar className="w-3 h-3" />
                      View stops
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
