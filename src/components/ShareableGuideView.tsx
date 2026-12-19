import React, { useState } from 'react';
import {
  Copy,
  Check,
  Printer,
  GitFork,
  ExternalLink,
  MapPin,
  Shirt,
  ArrowLeft,
} from 'lucide-react';
import type { BudgetSummary, ReadinessBreakdown, Trip } from '../types/trip';
import { formatDateRange, formatMoney } from '../utils/tripLogic';
import { TripImage } from './TripImage';
import { cityPlace } from '../utils/placeReference';

interface ShareableGuideViewProps {
  trip: Trip;
  readiness: ReadinessBreakdown;
  budget: BudgetSummary;
  isStandaloneShareMode?: boolean;
  onForkTrip: () => void;
  onExitShareMode?: () => void;
}

export const ShareableGuideView: React.FC<ShareableGuideViewProps> = ({
  trip,
  readiness,
  budget,
  isStandaloneShareMode = false,
  onForkTrip,
  onExitShareMode,
}) => {
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?trip=${encodeURIComponent(
          trip.slug
        )}&view=share`
      : `?trip=${trip.slug}&view=share`;

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handlePrint = () => {
    window.print();
  };

  const openStandaloneUrl = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('trip', trip.slug);
    url.searchParams.set('view', 'share');
    window.history.pushState({}, '', url.toString());
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Guide Action Header */}
      <div className="no-print rounded-2xl border border-[#EBEBEB] bg-[#F7F7F7] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {isStandaloneShareMode && onExitShareMode && (
            <button
              type="button"
              onClick={onExitShareMode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#EBEBEB] text-xs font-semibold text-[#222222] hover:bg-[#EBEBEB]/60 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Workspace
            </button>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#222222]">
              Shareable Airbnb-Style Guidebook
            </p>
            <p className="font-mono-tabular text-[11px] text-[#717171] truncate max-w-[340px]">
              ?trip={trip.slug}&amp;view=share
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#EBEBEB] text-xs font-semibold text-[#222222] hover:bg-[#EBEBEB]/50 cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#008A05]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? 'Link Copied' : 'Copy Link'}
          </button>

          {!isStandaloneShareMode && (
            <button
              type="button"
              onClick={openStandaloneUrl}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#EBEBEB] text-xs font-semibold text-[#222222] hover:bg-[#EBEBEB]/50 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Preview Share Link
            </button>
          )}

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#EBEBEB] text-xs font-semibold text-[#222222] hover:bg-[#EBEBEB]/50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print to PDF
          </button>

          <button
            type="button"
            onClick={onForkTrip}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF385C] hover:bg-[#E03050] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <GitFork className="w-3.5 h-3.5" />
            Fork &amp; Customize
          </button>
        </div>
      </div>

      {/* Editorial Guidebook Body */}
      <article className="space-y-8">
        <header className="rounded-2xl overflow-hidden border border-[#EBEBEB] bg-white">
          <div className="aspect-[16/9] w-full relative bg-[#F7F7F7]">
            <TripImage
              src={trip.coverImageUrl}
            place={cityPlace(trip.days[0])}
              alt={trip.title}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-6 text-white">
              <p className="text-xs font-medium text-white/85">
                TripReady Guidebook · {trip.destination} ·{' '}
                {formatDateRange(trip.startDate, trip.endDate)}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1 [text-wrap:balance]">
                {trip.title}
              </h1>
              <p className="text-sm text-white/85 mt-1">
                Curated for {trip.companions.map((c) => c.name).join(', ')} ·{' '}
                {trip.styleVibe}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EBEBEB] p-4 bg-white text-center">
            <div className="py-2 sm:py-0">
              <p className="text-xs text-[#717171]">Duration</p>
              <p className="font-mono-tabular text-sm font-bold text-[#222222] mt-0.5">
                {trip.days.length} Days
              </p>
            </div>
            <div className="py-2 sm:py-0">
              <p className="text-xs text-[#717171]">Mapped Stops</p>
              <p className="font-mono-tabular text-sm font-bold text-[#222222] mt-0.5">
                {trip.days.reduce((a, d) => a + d.stops.length, 0)} Places
              </p>
            </div>
            <div className="py-2 sm:py-0">
              <p className="text-xs text-[#717171]">Planned Budget</p>
              <p className="font-mono-tabular text-sm font-bold text-[#222222] mt-0.5">
                {formatMoney(budget.totalPlannedUsd, trip.displayCurrency)}
              </p>
            </div>
            <div className="py-2 sm:py-0">
              <p className="text-xs text-[#717171]">Prep Readiness</p>
              <p className="font-mono-tabular text-sm font-bold text-[#FF385C] mt-0.5">
                {readiness.total}%
              </p>
            </div>
          </div>
        </header>

        {/* Day-by-Day Guide Chapters */}
        <div className="space-y-6">
          {trip.days.map((day) => (
            <section
              key={day.id}
              className="rounded-2xl border border-[#EBEBEB] bg-white p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#EBEBEB]">
                <div>
                  <p className="text-xs font-semibold text-[#FF385C]">
                    Day {day.dayNumber} · {day.city} · {day.date}
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#222222] mt-0.5">
                    {day.headline}
                  </h2>
                </div>
                <span className="text-xs text-[#717171] font-mono-tabular">
                  {day.weather.forecastAvailable === false ? "Forecast not checked" : `${day.weather.condition} · ${day.weather.highC}°/${day.weather.lowC}°C`}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                <div className="md:col-span-7 space-y-3">
                  {day.stops.map((stop, idx) => (
                    <div key={stop.id} className="flex items-start gap-3">
                      <span
                        className="w-6 h-6 rounded-full text-white font-mono-tabular text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5"
                        style={{ backgroundColor: day.color }}
                      >
                        {idx + 1}
                      </span>
                      <div>
                        <p className="text-xs text-[#717171]">
                          {stop.timeBlock} · {stop.timeLabel}
                        </p>
                        <p className="text-sm font-bold text-[#222222]">{stop.title}</p>
                        <p className="text-xs text-[#717171] inline-flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3" />
                          {stop.locationName}
                        </p>
                        {stop.notes && (
                          <p className="text-xs text-[#717171] mt-1">{stop.notes}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="md:col-span-5 rounded-xl bg-[#F7F7F7] border border-[#EBEBEB] p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#222222]">
                    <Shirt className="w-3.5 h-3.5 text-[#FF385C]" />
                    Wear: {day.outfit.title}
                  </div>
                  <p className="text-xs text-[#717171]">
                    {day.outfit.top} · {day.outfit.bottom} · {day.outfit.footwear}
                  </p>
                  <p className="text-[11px] text-[#222222] pt-2 border-t border-[#EBEBEB]">
                    <span className="font-semibold">Dress code: </span>
                    {day.outfit.dressCodeRule}
                  </p>
                </div>
              </div>
            </section>
          ))}
        </div>
      </article>
    </div>
  );
};
