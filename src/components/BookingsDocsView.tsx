import React, { useState } from 'react';
import {
  Plane,
  Building2,
  Car,
  Ticket,
  Copy,
  Check,
  Plus,
  FileText,
} from 'lucide-react';
import type {
  BookingCategory,
  BookingItem,
  BookingStatus,
  ReadinessBreakdown,
  Trip,
} from '../types/trip';
import { formatMoney } from '../utils/tripLogic';

interface BookingsDocsViewProps {
  trip: Trip;
  readiness: ReadinessBreakdown;
  onUpdateBookingStatus: (bookingId: string, status: BookingStatus) => void;
  onAddBooking: (booking: Omit<BookingItem, 'id'>) => void;
  onToggleDocument: (docId: string) => void;
}

export const BookingsDocsView: React.FC<BookingsDocsViewProps> = ({
  trip,
  readiness,
  onUpdateBookingStatus,
  onAddBooking,
  onToggleDocument,
}) => {
  const [copiedPnr, setCopiedPnr] = useState<string | null>(null);
  const [filterCat, setFilterCat] = useState<'All' | BookingCategory>('All');
  const [showAddForm, setShowAddForm] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<BookingCategory>('Activity');
  const [provider, setProvider] = useState('');
  const [pnrCode, setPnrCode] = useState('');
  const [location, setLocation] = useState('');
  const [costUsd, setCostUsd] = useState('80');

  const handleCopy = (pnr: string) => {
    navigator.clipboard?.writeText(pnr).catch(() => {});
    setCopiedPnr(pnr);
    setTimeout(() => setCopiedPnr(null), 1500);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddBooking({
      title: title.trim(),
      category,
      provider: provider.trim() || 'Direct Booking',
      pnrCode: pnrCode.trim() || 'PENDING',
      checkInLabel: trip.startDate,
      checkOutLabel: trip.endDate,
      location: location.trim() || trip.destination,
      status: 'Confirmed',
      costUsd: Math.max(0, Number(costUsd) || 0),
    });
    setTitle('');
    setProvider('');
    setPnrCode('');
    setLocation('');
    setShowAddForm(false);
  };

  const visibleBookings = trip.bookings.filter(
    (b) => filterCat === 'All' || b.category === filterCat
  );

  const iconForCategory = (cat: BookingCategory) => {
    if (cat === 'Flight') return Plane;
    if (cat === 'Stay') return Building2;
    if (cat === 'Transfer') return Car;
    return Ticket;
  };

  return (
    <div className="space-y-8 pb-14">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EBEBEB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#222222] tracking-tight">
            Bookings &amp; Travel Documents Vault
          </h1>
          <p className="text-sm text-[#717171] mt-1">
            Confirmations, PNR codes, and entry checklists feeding your{' '}
            <span className="font-mono-tabular font-semibold text-[#FF385C]">
              {readiness.total}%
            </span>{' '}
            Trip Readiness Score.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#222222] text-white text-xs font-semibold hover:bg-black cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Booking
        </button>
      </div>

      {/* Travel Documents Checklist */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#222222] flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#FF385C]" />
            Entry &amp; Travel Documents ({readiness.docsDone}/{readiness.docsTotal})
          </h2>
          <span className="font-mono-tabular text-xs font-semibold text-[#717171]">
            35% of Readiness Score
          </span>
        </div>

        <div className="rounded-2xl border border-[#EBEBEB] bg-white divide-y divide-[#EBEBEB]">
          {trip.documents.map((doc) => (
            <label
              key={doc.id}
              className="px-4 py-3.5 flex items-start justify-between gap-4 hover:bg-[#F7F7F7]/50 transition-colors cursor-pointer"
            >
              <div className="flex items-start gap-3 min-w-0">
                <input
                  type="checkbox"
                  checked={doc.completed}
                  onChange={() => onToggleDocument(doc.id)}
                  className="mt-1 w-4 h-4 rounded accent-[#FF385C] cursor-pointer"
                />
                <div className="min-w-0">
                  <p
                    className={`text-sm font-semibold ${
                      doc.completed ? 'text-[#717171] line-through' : 'text-[#222222]'
                    }`}
                  >
                    {doc.title}
                  </p>
                  <p className="text-xs text-[#717171] mt-0.5">{doc.subtitle}</p>
                  <p className="text-[11px] text-[#717171] mt-1">
                    {doc.requiredFor} · Owner: {doc.assignee}
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                  doc.completed ? 'text-[#008A05]' : 'text-[#D97706]'
                }`}
              >
                {doc.completed ? 'Complete' : doc.dueLabel}
              </span>
            </label>
          ))}
        </div>
      </section>

      {/* Add Booking Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="rounded-2xl border border-[#EBEBEB] bg-[#F7F7F7] p-4 space-y-3"
        >
          <p className="text-xs font-semibold text-[#222222]">New Booking Confirmation</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Title (e.g., GrabCar Airport Transfer)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as BookingCategory)}
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            >
              <option value="Flight">Flight</option>
              <option value="Stay">Stay</option>
              <option value="Transfer">Transfer</option>
              <option value="Activity">Activity</option>
            </select>
            <input
              type="text"
              placeholder="Provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            />
            <input
              type="text"
              placeholder="PNR / Reference code"
              value={pnrCode}
              onChange={(e) => setPnrCode(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            />
            <input
              type="text"
              placeholder="Location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            />
            <input
              type="number"
              min="0"
              placeholder="Cost (USD)"
              value={costUsd}
              onChange={(e) => setCostUsd(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 text-xs font-semibold text-[#717171] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl bg-[#FF385C] text-white text-xs font-semibold cursor-pointer"
            >
              Save Booking
            </button>
          </div>
        </form>
      )}

      {/* Bookings Vault */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-[#222222]">
            Flights, Stays &amp; Reservations ({readiness.bookingsDone}/{readiness.bookingsTotal} Confirmed)
          </h2>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F7F7F7] border border-[#EBEBEB]">
            {(['All', 'Flight', 'Stay', 'Activity', 'Transfer'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCat(cat)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filterCat === cat
                    ? 'bg-white text-[#222222] shadow-sm'
                    : 'text-[#717171] hover:text-[#222222]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {visibleBookings.map((booking) => {
            const Icon = iconForCategory(booking.category);
            return (
              <div
                key={booking.id}
                className="rounded-2xl border border-[#EBEBEB] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#F7F7F7] border border-[#EBEBEB] flex items-center justify-center shrink-0 text-[#222222]">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#717171]">
                      <span className="font-medium text-[#222222]">{booking.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{booking.provider}</span>
                      <span aria-hidden="true">·</span>
                      <span>{booking.location}</span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[#222222] mt-0.5">
                      {booking.title}
                    </h3>
                    <p className="font-mono-tabular text-xs text-[#717171] mt-1">
                      {booking.checkInLabel} → {booking.checkOutLabel}
                    </p>
                    {booking.notes && (
                      <p className="text-xs text-[#717171] mt-1">{booking.notes}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(booking.pnrCode)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F7F7] border border-[#EBEBEB] font-mono-tabular text-xs font-semibold text-[#222222] hover:bg-[#EBEBEB]/60 cursor-pointer"
                    >
                      {copiedPnr === booking.pnrCode ? (
                        <Check className="w-3 h-3 text-[#008A05]" />
                      ) : (
                        <Copy className="w-3 h-3 text-[#717171]" />
                      )}
                      {booking.pnrCode}
                    </button>
                    <span className="font-mono-tabular text-sm font-bold text-[#222222]">
                      {formatMoney(booking.costUsd, trip.displayCurrency)}
                    </span>
                  </div>

                  <select
                    aria-label={`Status for ${booking.title}`}
                    value={booking.status}
                    onChange={(e) =>
                      onUpdateBookingStatus(booking.id, e.target.value as BookingStatus)
                    }
                    className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                      booking.status === 'Confirmed'
                        ? 'border-[#008A05]/30 bg-[#008A05]/10 text-[#008A05]'
                        : booking.status === 'Pending'
                          ? 'border-[#D97706]/30 bg-[#D97706]/10 text-[#D97706]'
                          : 'border-[#EBEBEB] bg-[#F7F7F7] text-[#717171]'
                    }`}
                  >
                    <option value="Confirmed">Confirmed</option>
                    <option value="Pending">Pending</option>
                    <option value="Researching">Researching</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
