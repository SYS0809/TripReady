import { TripImage } from './TripImage';
import { stopPlace } from '../utils/placeReference';
import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  MapPin,
  Navigation,
  ArrowUp,
  ArrowDown,
  Plus,
  Sun,
  CloudRain,
  Wind,
  Ticket,
  Trash2,
} from 'lucide-react';
import type {
  BookingItem,
  CurrencyCode,
  ItineraryStop,
  TimeBlock,
  TripDay,
  WorkspaceSection,
} from '../types/trip';
import { formatMoney } from '../utils/tripLogic';

interface ItineraryViewProps {
  days: TripDay[];
  bookings: BookingItem[];
  displayCurrency: CurrencyCode;
  selectedStopId: string | null;
  activeDayNumber: number | null;
  onSelectStop: (stopId: string, dayNumber: number) => void;
  onFocusDayOnMap: (dayNumber: number | null) => void;
  onReorderStop: (dayIndex: number, stopId: string, direction: 'up' | 'down') => void;
  onMoveStopToDay: (fromDayIndex: number, stopId: string, toDayIndex: number) => void;
  onAddStop: (dayIndex: number, stop: Omit<ItineraryStop, 'id'>) => void;
  onDeleteStop: (dayIndex: number, stopId: string) => void;
  onJumpToBookings: (section: WorkspaceSection) => void;
}

export const ItineraryView: React.FC<ItineraryViewProps> = ({
  days,
  bookings,
  displayCurrency,
  selectedStopId,
  activeDayNumber,
  onSelectStop,
  onFocusDayOnMap,
  onReorderStop,
  onMoveStopToDay,
  onAddStop,
  onDeleteStop,
  onJumpToBookings,
}) => {
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    days.forEach((d, idx) => {
      initial[d.id] = idx < 2;
    });
    return initial;
  });

  const [addingDayIndex, setAddingDayIndex] = useState<number | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newTimeBlock, setNewTimeBlock] = useState<TimeBlock>('Afternoon');
  const [newTimeLabel, setNewTimeLabel] = useState('03:00 PM');
  const [newTransitNote, setNewTransitNote] = useState('15 min GrabCar');
  const [newCostUsd, setNewCostUsd] = useState('25');

  const toggleDay = (dayId: string, dayNumber: number) => {
    setExpandedDays((prev) => {
      const next = !prev[dayId];
      if (next) {
        onFocusDayOnMap(dayNumber);
      }
      return { ...prev, [dayId]: next };
    });
  };

  const handleAddSubmit = (e: React.FormEvent, dayIndex: number) => {
    e.preventDefault();
    if (!newTitle.trim() || !newLocation.trim()) return;
    const baseStop = days[dayIndex]?.stops[0];
    onAddStop(dayIndex, {
      timeBlock: newTimeBlock,
      timeLabel: newTimeLabel.trim() || '03:00 PM',
      title: newTitle.trim(),
      category: 'Activity',
      locationName: newLocation.trim(),
      lat: baseStop ? baseStop.lat + 0.008 : 3.15,
      lng: baseStop ? baseStop.lng + 0.008 : 101.71,
      transitNote: newTransitNote.trim() || 'Short local transfer',
      estimatedCostUsd: Math.max(0, Number(newCostUsd) || 0),
      notes: 'Added to day plan.',
    });
    setNewTitle('');
    setNewLocation('');
    setAddingDayIndex(null);
  };

  return (
    <div className="space-y-6 pb-14">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EBEBEB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#222222] tracking-tight">
            Day-by-Day Itinerary
          </h1>
          <p className="text-sm text-[#717171] mt-1">
            Click any stop to highlight its pin on the map, or reorder stops across days.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const allOpen: Record<string, boolean> = {};
              days.forEach((d) => {
                allOpen[d.id] = true;
              });
              setExpandedDays(allOpen);
              onFocusDayOnMap(null);
            }}
            className="px-3 py-1.5 rounded-lg border border-[#EBEBEB] text-xs font-semibold text-[#222222] hover:bg-[#F7F7F7] transition-colors cursor-pointer"
          >
            Expand All Days
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {days.map((day, dayIndex) => {
          const isExpanded = expandedDays[day.id] ?? false;
          const isFocusedDay = activeDayNumber === day.dayNumber;
          const hasCostCoverage = day.stops.some(stop => stop.costEstimateAvailable !== undefined);
          const knownStops = day.stops.filter(stop => stop.costEstimateAvailable === true);
          const estimatedStopSubtotal = knownStops.reduce((sum, stop) => sum + stop.estimatedCostUsd, 0);
          const WeatherIcon =
            day.weather.condition === 'Tropical Showers'
              ? CloudRain
              : day.weather.condition === 'Breezy'
                ? Wind
                : Sun;

          return (
            <section
              key={day.id}
              className={`rounded-2xl border transition-colors bg-white ${
                isFocusedDay ? 'border-[#222222]' : 'border-[#EBEBEB]'
              }`}
            >
              {/* Day Accordion Header */}
              <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => toggleDay(day.id, day.dayNumber)}
                  aria-expanded={isExpanded}
                  className="flex-1 flex items-start sm:items-center gap-3.5 text-left min-w-0 cursor-pointer"
                >
                  <span
                    className="w-8 h-8 rounded-full text-white font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 sm:mt-0"
                    style={{ backgroundColor: day.color }}
                  >
                    D{day.dayNumber}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#717171]">
                      <span className="font-semibold text-[#222222]">{day.city}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{day.date}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <WeatherIcon className="w-3.5 h-3.5" />
                        {day.weather.forecastAvailable === false ? "Forecast not checked" : `${day.weather.highC}°/${day.weather.lowC}°C · ${day.weather.rainChancePct}% rain`}
                      </span>
                    </div>
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#222222] mt-0.5 truncate">
                      {day.headline}
                    </h2>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onFocusDayOnMap(day.dayNumber)}
                    className={`hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isFocusedDay
                        ? 'bg-[#FF385C] text-white'
                        : 'bg-[#F7F7F7] text-[#222222] hover:bg-[#EBEBEB]'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Map Day {day.dayNumber}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleDay(day.id, day.dayNumber)}
                    aria-label={isExpanded ? `Collapse Day ${day.dayNumber}` : `Expand Day ${day.dayNumber}`}
                    className="p-2 rounded-lg hover:bg-[#F7F7F7] text-[#717171] cursor-pointer"
                  >
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Expanded Stops */}
              {isExpanded && (
                <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-[#EBEBEB] space-y-3">
                  <p className="text-xs text-[#717171] bg-[#F7F7F7] rounded-xl px-3.5 py-2">
                    Weather note: {day.weather.summary}
                  </p>

                  {hasCostCoverage && (
                    <p className="text-xs text-[#717171]">
                      {knownStops.length
                        ? `Estimated group cost for ${knownStops.length}/${day.stops.length} stops: ${formatMoney(estimatedStopSubtotal, displayCurrency)}`
                        : 'No stop cost estimates for this day.'}
                    </p>
                  )}

                  <div className="space-y-3">
                    {day.stops.map((stop, stopIdx) => {
                      const isSelected = selectedStopId === stop.id;
                      const linkedBooking = stop.bookingRefId
                        ? bookings.find((b) => b.id === stop.bookingRefId)
                        : undefined;

                      return (
                        <div
                          key={stop.id}
                          className={`rounded-xl border p-4 transition-colors ${
                            isSelected
                              ? 'border-[#FF385C] bg-[#FF385C]/[0.03]'
                              : 'border-[#EBEBEB] bg-white hover:border-[#CCCCCC]'
                          }`}
                        >
                          <TripImage place={stopPlace(stop, day.city)} alt={stop.locationName}
                            showLocationStatus className="mb-3 h-32 w-full overflow-hidden rounded-lg sm:h-40" />
                          <div className="flex items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => onSelectStop(stop.id, day.dayNumber)}
                              className="flex-1 text-left min-w-0 cursor-pointer"
                            >
                              <div className="flex flex-wrap items-center gap-2 text-xs text-[#717171]">
                                <span
                                  className="font-mono-tabular font-bold text-white px-1.5 py-0.5 rounded text-[11px]"
                                  style={{
                                    backgroundColor: isSelected ? '#FF385C' : day.color,
                                  }}
                                >
                                  {day.dayNumber}.{stopIdx + 1}
                                </span>
                                <span className="font-semibold text-[#222222]">
                                  {stop.timeBlock}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">{stop.timeLabel}</span>
                                <span aria-hidden="true">·</span>
                                <span>{stop.category}</span>
                              </div>
                              <h3 className="font-display text-base font-bold text-[#222222] mt-1.5">
                                {stop.title}
                              </h3>
                              <p className="text-xs text-[#717171] mt-0.5">
                                {stop.locationName}
                              </p>
                            </button>

                            <div className="text-right shrink-0">
                              <p className="font-mono-tabular text-sm font-semibold text-[#222222]">
                                {stop.costEstimateAvailable === false ? "Cost not estimated" : formatMoney(stop.estimatedCostUsd, displayCurrency)}
                              </p>
                              {stop.costEstimateAvailable !== false && <p className="text-[11px] text-[#717171]">est. group</p>}
                            </div>
                          </div>

                          <div className="mt-3 pt-2.5 border-t border-[#EBEBEB] flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-3 text-[#717171]">
                              <span className="inline-flex items-center gap-1 text-[#222222]">
                                <Navigation className="w-3 h-3 text-[#FF385C]" />
                                {stop.transitNote}
                              </span>
                              {linkedBooking && (
                                <button
                                  type="button"
                                  onClick={() => onJumpToBookings('bookings')}
                                  className="inline-flex items-center gap-1 font-mono-tabular text-[#0071C2] hover:underline cursor-pointer"
                                >
                                  <Ticket className="w-3 h-3" />
                                  PNR: {linkedBooking.pnrCode}
                                </button>
                              )}
                            </div>

                            {/* Reorder / Move-to-day controls */}
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={stopIdx === 0}
                                onClick={() => onReorderStop(dayIndex, stop.id, 'up')}
                                aria-label={`Move ${stop.title} up`}
                                className="p-1.5 rounded-lg border border-[#EBEBEB] text-[#222222] disabled:opacity-35 hover:bg-[#F7F7F7] cursor-pointer disabled:cursor-not-allowed"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={stopIdx === day.stops.length - 1}
                                onClick={() => onReorderStop(dayIndex, stop.id, 'down')}
                                aria-label={`Move ${stop.title} down`}
                                className="p-1.5 rounded-lg border border-[#EBEBEB] text-[#222222] disabled:opacity-35 hover:bg-[#F7F7F7] cursor-pointer disabled:cursor-not-allowed"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <select
                                aria-label={`Move ${stop.title} to another day`}
                                value={dayIndex}
                                onChange={(e) =>
                                  onMoveStopToDay(dayIndex, stop.id, Number(e.target.value))
                                }
                                className="px-2 py-1 rounded-lg border border-[#EBEBEB] text-xs text-[#222222] bg-white cursor-pointer"
                              >
                                {days.map((targetDay, tIdx) => (
                                  <option key={targetDay.id} value={tIdx}>
                                    Day {targetDay.dayNumber}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => onDeleteStop(dayIndex, stop.id)}
                                aria-label={`Remove ${stop.title}`}
                                className="p-1.5 rounded-lg border border-[#EBEBEB] text-[#717171] hover:text-[#FF385C] hover:bg-[#F7F7F7] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {stop.notes && (
                            <p className="text-xs text-[#717171] mt-2">{stop.notes}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Inline Add Stop Form */}
                  {addingDayIndex === dayIndex ? (
                    <form
                      onSubmit={(e) => handleAddSubmit(e, dayIndex)}
                      className="rounded-xl border border-[#EBEBEB] bg-[#F7F7F7] p-4 space-y-3"
                    >
                      <p className="text-xs font-semibold text-[#222222]">
                        Add Stop to Day {day.dayNumber} ({day.city})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          required
                          placeholder="Stop title (e.g., Merchant's Lane Brunch)"
                          value={newTitle}
                          onChange={(e) => setNewTitle(e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#EBEBEB] bg-white text-sm text-[#222222]"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Location / neighborhood"
                          value={newLocation}
                          onChange={(e) => setNewLocation(e.target.value)}
                          className="px-3 py-2 rounded-lg border border-[#EBEBEB] bg-white text-sm text-[#222222]"
                        />
                        <div className="flex gap-2">
                          <select
                            value={newTimeBlock}
                            onChange={(e) => setNewTimeBlock(e.target.value as TimeBlock)}
                            className="px-3 py-2 rounded-lg border border-[#EBEBEB] bg-white text-sm text-[#222222]"
                          >
                            <option value="Morning">Morning</option>
                            <option value="Afternoon">Afternoon</option>
                            <option value="Evening">Evening</option>
                          </select>
                          <input
                            type="text"
                            placeholder="02:30 PM"
                            value={newTimeLabel}
                            onChange={(e) => setNewTimeLabel(e.target.value)}
                            className="flex-1 px-3 py-2 rounded-lg border border-[#EBEBEB] bg-white text-sm text-[#222222]"
                          />
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Transit note"
                            value={newTransitNote}
                            onChange={(e) => setNewTransitNote(e.target.value)}
                            className="flex-1 px-3 py-2 rounded-lg border border-[#EBEBEB] bg-white text-sm text-[#222222]"
                          />
                          <input
                            type="number"
                            min="0"
                            placeholder="USD"
                            value={newCostUsd}
                            onChange={(e) => setNewCostUsd(e.target.value)}
                            className="w-24 px-3 py-2 rounded-lg border border-[#EBEBEB] bg-white text-sm text-[#222222]"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAddingDayIndex(null)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#717171] hover:text-[#222222] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-lg bg-[#222222] text-white text-xs font-semibold hover:bg-black cursor-pointer"
                        >
                          Save Stop
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingDayIndex(dayIndex)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#222222] hover:text-[#FF385C] pt-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add stop to Day {day.dayNumber}
                    </button>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
