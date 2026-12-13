import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Search,
  ShoppingBag,
  Sparkles,
  Plus,
  Minus,
  ShieldAlert,
  Shirt,
  Sun,
  CloudRain,
  Wind,
} from 'lucide-react';
import type { PackingCategory, PackingItem, Trip } from '../types/trip';
import { formatMoney } from '../utils/tripLogic';
import {
  outfitPieces,
  retailerSearchUrls,
  type OutfitPiece,
  type WardrobeStatus,
} from '../utils/wardrobe';
import { WardrobePieces } from './WardrobePieces';
import { outfitForProfile, type OutfitProfile, type OutfitStyle } from '../utils/outfitProfiles';
import { OutfitImageGenerator } from './OutfitImageGenerator';

interface OutfitsPackingViewProps {
  trip: Trip;
  onSetOutfitProfile: (travelerId: string, profile: OutfitProfile | null) => void;
  onSetOutfitStyle: (travelerId: string, style: OutfitStyle) => void;
  onSetWardrobeChoice: (
    travelerId: string,
    piece: OutfitPiece,
    status: WardrobeStatus | null,
  ) => void;
  onToggleWardrobePacked: (travelerId: string, key: string) => void;
  onToggleOutfitFinalized: (dayId: string) => void;
  onTogglePackingItem: (itemId: string) => void;
  onUpdatePackingQty: (itemId: string, delta: number) => void;
  onAddPackingItem: (item: Omit<PackingItem, 'id'>) => void;
  onToggleShoppingPurchased: (shoppingItemId: string) => void;
  onOpenStylistForDay: (dayNumber: number, travelerId?: string) => void;
}

type SubTab = 'outfits' | 'capsule' | 'packing' | 'shopping';

export const OutfitsPackingView: React.FC<OutfitsPackingViewProps> = ({
  trip,
  onSetOutfitProfile,
  onSetOutfitStyle,
  onSetWardrobeChoice,
  onToggleWardrobePacked,
  onToggleOutfitFinalized,
  onTogglePackingItem,
  onUpdatePackingQty,
  onAddPackingItem,
  onToggleShoppingPurchased,
  onOpenStylistForDay,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('outfits');
  const [selectedDay, setSelectedDay] = useState<number | 'all'>('all');
  const [visibleDay, setVisibleDay] = useState<number | null>(null);
  const dayNavigationRef = useRef<HTMLDivElement>(null);
  const [selectedTraveler, setSelectedTraveler] = useState<string>(
    trip.companions[0]?.id ?? '',
  );
  const travelerId = trip.companions.some(
    (person) => person.id === selectedTraveler,
  )
    ? selectedTraveler
    : (trip.companions[0]?.id ?? '');
  const choices = trip.wardrobeChoices ?? [];
  const profile = trip.outfitProfiles?.[travelerId] ?? 'men';
  const outfitStyle = trip.outfitStyles?.[travelerId] ?? 'casual';
  const displayDays = useMemo(
    () => trip.days.map((day) => ({ ...day, outfit: { ...outfitForProfile(day, profile, trip, outfitStyle), ...trip.sharedOutfitOverrides?.[day.id], ...trip.outfitOverrides?.[travelerId]?.[day.id] } })),
    [trip.days, trip.destination, trip.styleVibe, trip.sharedOutfitOverrides, trip.outfitOverrides, travelerId, profile, outfitStyle],
  );
  const allPieces = useMemo(() => outfitPieces(displayDays), [displayDays]);
  const savedOtherPieces = choices.filter((choice) => choice.travelerId === travelerId && !allPieces.some((piece) => piece.key === choice.key));

  useEffect(() => {
    if (subTab !== 'outfits' || selectedDay !== 'all') return;
    const navigation = dayNavigationRef.current;
    if (!navigation) return;
    const scrollRoot = navigation.closest('.workspace-scroll');
    const updateVisibleDay = () => {
      const scrollPosition = scrollRoot && scrollRoot.scrollHeight > scrollRoot.clientHeight + 1
        ? scrollRoot.scrollTop
        : window.scrollY;
      if (scrollPosition <= 0) {
        setVisibleDay(null);
        return;
      }
      const threshold = Math.max(navigation.getBoundingClientRect().bottom + 16, window.innerHeight / 2);
      const cards = Array.from(navigation.parentElement?.querySelectorAll<HTMLElement>('[data-outfit-day]') ?? []);
      const current = cards.reduce<HTMLElement | null>((result, card) =>
        card.getBoundingClientRect().top <= threshold ? card : result, null);
      const firstVisible = cards.find((card) => card.getBoundingClientRect().top < window.innerHeight);
      setVisibleDay(current || firstVisible ? Number((current ?? firstVisible)!.dataset.outfitDay) : null);
    };
    scrollRoot?.addEventListener('scroll', updateVisibleDay, { passive: true });
    window.addEventListener('scroll', updateVisibleDay, { passive: true });
    setVisibleDay(null);
    return () => {
      scrollRoot?.removeEventListener('scroll', updateVisibleDay);
      window.removeEventListener('scroll', updateVisibleDay);
    };
  }, [subTab, selectedDay, trip.id, trip.days.length]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAssignee, setSelectedAssignee] = useState<string>('All');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] =
    useState<PackingCategory>('Clothing');
  const [newItemAssignee, setNewItemAssignee] = useState<string>(
    trip.companions[0]?.name ?? 'Shared',
  );

  const packingDoneCount =
    trip.packingItems.filter((p) => p.packed).length +
    choices.filter((choice) => choice.status === 'closet' && choice.packed)
      .length;
  const packingTotal = trip.packingItems.length + choices.length;
  const packingProgressPct =
    packingTotal === 0
      ? 0
      : Math.round((packingDoneCount / packingTotal) * 100);

  const filteredPacking = useMemo(() => {
    return trip.packingItems.filter((item) => {
      const matchesQuery = item.name
        .toLowerCase()
        .includes(searchQuery.trim().toLowerCase());
      const matchesAssignee =
        selectedAssignee === 'All' || item.assignee === selectedAssignee;
      const matchesCategory =
        selectedCategory === 'All' || item.category === selectedCategory;
      return matchesQuery && matchesAssignee && matchesCategory;
    });
  }, [trip.packingItems, searchQuery, selectedAssignee, selectedCategory]);

  const handleAddPackingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    onAddPackingItem({
      name: newItemName.trim(),
      category: newItemCategory,
      quantity: 1,
      assignee: newItemAssignee,
      packed: false,
    });
    setNewItemName('');
  };

  const unpurchasedCount =
    trip.shoppingItems.filter((s) => !s.purchased).length +
    choices.filter((choice) => choice.status === 'need').length;
  const travelerName = (id: string) =>
    trip.companions.find((person) => person.id === id)?.name ?? 'Traveler';

  return (
    <div className="space-y-6 pb-14">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EBEBEB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#222222] tracking-tight">
            Wardrobe, Packing &amp; Gear
          </h1>
          <p className="text-sm text-[#717171] mt-1">
            Weather-paired looks with cultural dress-code notes and shoppable
            packing lists.
          </p>
        </div>

        {/* Segmented Sub-Tab Controls */}
        <div
          role="tablist"
          aria-label="Outfits and packing tabs"
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F7F7F7] border border-[#EBEBEB]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'outfits'}
            onClick={() => setSubTab('outfits')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'outfits'
                ? 'bg-white text-[#222222] shadow-sm'
                : 'text-[#717171] hover:text-[#222222]'
            }`}
          >
            Day Outfits ({trip.days.filter((d) => d.outfit.finalized).length}/
            {trip.days.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'capsule'}
            onClick={() => setSubTab('capsule')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${subTab === 'capsule' ? 'bg-white text-[#222] shadow-sm' : 'text-[#717171]'}`}
          >
            Capsule
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'packing'}
            onClick={() => setSubTab('packing')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'packing'
                ? 'bg-white text-[#222222] shadow-sm'
                : 'text-[#717171] hover:text-[#222222]'
            }`}
          >
            Packing ({packingDoneCount}/{packingTotal})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'shopping'}
            onClick={() => setSubTab('shopping')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'shopping'
                ? 'bg-white text-[#222222] shadow-sm'
                : 'text-[#717171] hover:text-[#222222]'
            }`}
          >
            Shop Gear ({unpurchasedCount} left)
          </button>
        </div>
      </div>

      {(subTab === 'outfits' || subTab === 'capsule') && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EBEBEB] bg-[#faf9f7] p-4">
          <div>
            <label
              htmlFor="wardrobe-traveler"
              className="text-sm font-semibold text-[#222]"
            >
              Plan wardrobe for
            </label>
            <p className="text-xs text-[#717171] mt-1">
              Select a traveler and clothing style to see their outfit suggestions.
            </p>
          </div>
          <select
            id="wardrobe-traveler"
            value={travelerId}
            onChange={(event) => setSelectedTraveler(event.target.value)}
            className="rounded-xl border border-[#ddd] bg-white px-3 py-2 text-sm"
          >
            {trip.companions.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
          {travelerId && (
            <fieldset className="flex items-center gap-3">
              <legend className="text-xs font-semibold text-[#555]">Clothing style</legend>
              {(['men', 'women'] as const).map((option) => (
                <label key={option} className="flex items-center gap-1.5 text-sm capitalize">
                  <input
                    type="radio"
                    name="outfit-profile"
                    value={option}
                    checked={profile === option}
                    onChange={() => onSetOutfitProfile(travelerId, option)}
                    className="accent-[#FF385C]"
                  />
                  {option}
                </label>
              ))}
            </fieldset>
          )}
          {travelerId && (
            <fieldset className="w-full">
              <legend className="text-xs font-semibold text-[#555]">Outfit style</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {(['classic', 'casual', 'modest'] as const).map((option) => (
                  <button key={option} type="button" aria-pressed={outfitStyle === option} onClick={() => onSetOutfitStyle(travelerId, option)} className={`rounded-full border px-4 py-2 text-xs font-semibold capitalize ${outfitStyle === option ? 'border-[#ff385c] bg-[#fff0f2] text-[#c62647]' : 'border-[#ddd] bg-white text-[#555]'}`}>
                    {option}
                  </button>
                ))}
              </div>
              {outfitStyle === 'modest' && <p className="mt-2 text-xs text-[#717171]">Loose, opaque pieces with covered shoulders, arms and legs.</p>}
            </fieldset>
          )}
          <p className="w-full text-xs text-[#717171]">Looks vary with your destination, style, activities and forecast. Color palettes are curated inspiration.</p>
        </div>
      )}
      {subTab === 'capsule' && (
        <section className="space-y-4">
          <div className="rounded-2xl bg-[#fff5f6] p-5">
            <h2 className="font-display text-xl font-bold">
              Your trip capsule
            </h2>
            <p className="mt-2 text-sm text-[#717171]">
              Pieces repeated with the same description are grouped across days.
              Adjust your choices as you plan your bag.
            </p>
            <p className="mt-2 text-xs text-[#717171]">
              For a light-packing starting point, consider the 5-4-3-2-1 guide:
              five tops, four bottoms, three pairs of shoes, two layers and one
              bag. Adapt it to your trip.
            </p>
            <p className="mt-2 text-xs font-semibold text-[#c62647]">
              {allPieces.length} distinct suggestions ·{' '}
              {
                choices.filter(
                  (item) =>
                    item.travelerId === travelerId && item.status === 'closet',
                ).length
              }{' '}
              in closet ·{' '}
              {
                choices.filter(
                  (item) =>
                    item.travelerId === travelerId && item.status === 'need',
                ).length
              }{' '}
              to buy
            </p>
          </div>
          {['Top', 'Bottom', 'Footwear', 'Layer', 'Accessories'].map(
            (label) => {
              const pieces = allPieces.filter((piece) => piece.label === label);
              return pieces.length > 0 ? (
                <div key={label} className="space-y-3">
                  <h3 className="font-display font-bold">
                    {label}{' '}
                    <span className="text-sm text-[#888]">
                      ({pieces.length})
                    </span>
                  </h3>
                  <WardrobePieces
                    trip={trip}
                    travelerId={travelerId}
                    pieces={pieces}
                    onChange={onSetWardrobeChoice}
                  />
                </div>
              ) : null;
            },
          )}
          {savedOtherPieces.length > 0 && <div className="space-y-3">
            <h3 className="font-display font-bold">Previously saved pieces</h3>
            <p className="text-sm text-[#717171]">These choices are from another outfit selection. Keep them for packing or shopping, or clear them below.</p>
            <WardrobePieces trip={trip} travelerId={travelerId} onChange={onSetWardrobeChoice} pieces={savedOtherPieces.map((choice) => ({ ...choice, label: ({ top: 'Top', bottom: 'Bottom', footwear: 'Footwear', outerwear: 'Layer', accessory: 'Accessories' } as const)[choice.slot], days: [] }))} />
          </div>}
        </section>
      )}

      {/* TAB 1: Weather-Aware Day Outfits */}
      {subTab === 'outfits' && (
        <div className="space-y-6">
          <div
            ref={dayNavigationRef}
            className="sticky top-16 lg:-top-6 z-20 flex flex-wrap gap-2 rounded-xl border border-[#EBEBEB] bg-white p-2 shadow-sm"
            aria-label="Filter outfits by day"
          >
            <button
              type="button"
              aria-pressed={selectedDay === 'all'}
              onClick={() => setSelectedDay('all')}
              className={`rounded-full border px-3 py-2 text-xs font-semibold ${selectedDay === 'all' && visibleDay === null ? 'border-[#ff385c] bg-[#fff0f2] text-[#c62647]' : 'border-[#ddd]'}`}
            >
              All days
            </button>
            {trip.days.map((day) => (
              <button
                key={day.id}
                type="button"
                aria-pressed={selectedDay === day.dayNumber}
                aria-current={selectedDay === 'all' && visibleDay === day.dayNumber ? 'true' : undefined}
                onClick={() => setSelectedDay(day.dayNumber)}
                className={`rounded-full border px-3 py-2 text-xs font-semibold ${selectedDay === day.dayNumber || (selectedDay === 'all' && visibleDay === day.dayNumber) ? 'border-[#ff385c] bg-[#fff0f2] text-[#c62647]' : 'border-[#ddd]'}`}
              >
                Day {day.dayNumber}
              </button>
            ))}
          </div>
          {displayDays
            .filter(
              (day) => selectedDay === 'all' || day.dayNumber === selectedDay,
            )
            .map((day) => {
              const WeatherIcon =
                day.weather.condition === 'Tropical Showers'
                  ? CloudRain
                  : day.weather.condition === 'Breezy'
                    ? Wind
                    : Sun;
              return (
                <article
                  key={day.id}
                  data-outfit-day={day.dayNumber}
                  className="rounded-2xl border border-[#EBEBEB] bg-white overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
                >
                  <div className="lg:col-span-5 bg-[#faf5f2] p-4">
                    <div className="mb-3 inline-flex px-2.5 py-1 rounded-full bg-white text-[#222222] text-xs font-semibold gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: day.color }}
                      />
                      Day {day.dayNumber} · {day.city}
                    </div>
                    <OutfitImageGenerator key={`${day.id}:${travelerId}:${profile}:${outfitStyle}`} day={day} profile={profile} style={outfitStyle} travelerId={travelerId} />
                  </div>

                  {/* Outfit Breakdown & Dress Code */}
                  <div className="lg:col-span-7 p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-xs text-[#717171] inline-flex items-center gap-1.5">
                            <WeatherIcon className="w-3.5 h-3.5" />
                            {day.weather.condition} · {day.weather.highC}°C ·{' '}
                            {day.weather.rainChancePct}% rain
                          </p>
                          <h2 className="font-display text-lg font-bold text-[#222222] mt-0.5">
                            {day.outfit.title}
                          </h2>
                        </div>

                        <button
                          type="button"
                          title="Finalization is shared across travelers for this day"
                          onClick={() => onToggleOutfitFinalized(day.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            day.outfit.finalized
                              ? 'bg-[#008A05]/10 text-[#008A05] border border-[#008A05]/25'
                              : 'bg-[#F7F7F7] text-[#222222] border border-[#EBEBEB] hover:bg-[#EBEBEB]'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {day.outfit.finalized
                            ? 'Look Finalized'
                            : 'Finalize Look'}
                        </button>
                      </div>

                      <div className="mt-4">
                        <WardrobePieces
                          trip={trip}
                          travelerId={travelerId}
                          pieces={outfitPieces([day])}
                          onChange={onSetWardrobeChoice}
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="rounded-xl bg-[#F7F7F7] border border-[#EBEBEB] px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
                        <ShieldAlert className="w-4 h-4 text-[#FF385C] shrink-0 mt-0.5" />
                        <p className="text-[#222222] leading-relaxed">
                          <span className="font-semibold">Dress code: </span>
                          {day.outfit.dressCodeRule}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs text-[#717171] inline-flex items-center gap-1">
                          <Shirt className="w-3.5 h-3.5" />
                          {day.outfit.vibe}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenStylistForDay(day.dayNumber, travelerId)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF385C] hover:underline cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Ask AI Stylist for swap
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
        </div>
      )}

      {/* TAB 2: Smart Packing Checklist */}
      {subTab === 'packing' && (
        <div className="space-y-5">
          {/* Live Progress Card */}
          <div className="rounded-2xl border border-[#EBEBEB] bg-white p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#717171]">Packing Progress</p>
                <p className="font-display text-xl font-bold text-[#222222] tabular-nums mt-0.5">
                  {packingDoneCount} of {packingTotal} items packed (
                  {packingProgressPct}%)
                </p>
              </div>
              <span className="font-mono-tabular text-sm font-bold text-[#FF385C]">
                {packingProgressPct}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#F7F7F7] overflow-hidden mt-3">
              <div
                className="h-full rounded-full bg-[#FF385C] transition-all duration-300"
                style={{ width: `${packingProgressPct}%` }}
              />
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#717171] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search packing items..."
                aria-label="Search packing items"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222] placeholder:text-[#717171]"
              />
            </div>

            <select
              aria-label="Filter by companion"
              value={selectedAssignee}
              onChange={(e) => setSelectedAssignee(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            >
              <option value="All">All travelers</option>
              <option value="Shared">Shared</option>
              {trip.companions.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            >
              <option value="All">All categories</option>
              <option value="Clothing">Clothing</option>
              <option value="Footwear">Footwear</option>
              <option value="Tech & Gear">Tech &amp; Gear</option>
              <option value="Toiletries">Toiletries</option>
              <option value="Documents & Money">Documents &amp; Money</option>
            </select>
          </div>

          {/* Add Packing Item Form */}
          <form
            onSubmit={handleAddPackingSubmit}
            className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#EBEBEB] bg-[#F7F7F7] p-3"
          >
            <input
              type="text"
              placeholder="Add item to pack (e.g., Motion sickness bands)"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            />
            <select
              aria-label="New packing item category"
              value={newItemCategory}
              onChange={(e) =>
                setNewItemCategory(e.target.value as PackingCategory)
              }
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            >
              <option value="Clothing">Clothing</option>
              <option value="Footwear">Footwear</option>
              <option value="Tech & Gear">Tech &amp; Gear</option>
              <option value="Toiletries">Toiletries</option>
              <option value="Documents & Money">Documents &amp; Money</option>
            </select>
            <select
              aria-label="Assign packing item to"
              value={newItemAssignee}
              onChange={(e) => setNewItemAssignee(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EBEBEB] bg-white text-sm text-[#222222]"
            >
              <option value="Shared">Shared</option>
              {trip.companions.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#222222] text-white text-xs font-semibold hover:bg-black cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Item
            </button>
          </form>

          {/* Checklist Rows */}
          {choices.filter(
            (choice) =>
              (selectedAssignee === 'All' ||
                travelerName(choice.travelerId) === selectedAssignee) &&
              (selectedCategory === 'All' ||
                (choice.slot === 'footwear' ? 'Footwear' : 'Clothing') ===
                  selectedCategory) &&
              choice.name
                .toLowerCase()
                .includes(searchQuery.trim().toLowerCase()),
          ).length > 0 && (
            <section className="rounded-2xl border border-[#EBEBEB] bg-white p-4">
              <h2 className="font-display font-bold mb-2">
                From your wardrobe
              </h2>
              {choices
                .filter(
                  (choice) =>
                    (selectedAssignee === 'All' ||
                      travelerName(choice.travelerId) === selectedAssignee) &&
                    (selectedCategory === 'All' ||
                      (choice.slot === 'footwear' ? 'Footwear' : 'Clothing') ===
                        selectedCategory) &&
                    choice.name
                      .toLowerCase()
                      .includes(searchQuery.trim().toLowerCase()),
                )
                .map((choice) => (
                  <div
                    key={choice.travelerId + choice.key}
                    className="flex items-center gap-3 border-t border-[#f0eeee] py-3 text-sm"
                  >
                    <label className="flex flex-1 items-center gap-3">
                      <input
                        type="checkbox"
                        checked={choice.packed}
                        disabled={choice.status === 'need'}
                        onChange={() =>
                          onToggleWardrobePacked(choice.travelerId, choice.key)
                        }
                        className="accent-[#FF385C]"
                      />
                      <span>
                        <span className={choice.packed ? 'line-through' : ''}>
                          {choice.name}
                        </span>
                        <span className="block text-xs text-[#717171]">
                          {travelerName(choice.travelerId)}
                          {choice.status === 'need' ? ' · Need to buy' : ''}
                        </span>
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onSetWardrobeChoice(
                          choice.travelerId,
                          {
                            key: choice.key,
                            name: choice.name,
                            slot: choice.slot,
                            label: '',
                            days: [],
                          },
                          null,
                        )
                      }
                      aria-label={`Remove ${choice.name} from ${travelerName(choice.travelerId)}'s wardrobe`}
                      className="text-xs font-semibold text-[#717171] hover:text-[#c62647]"
                    >
                      Remove
                    </button>
                  </div>
                ))}
            </section>
          )}
          {filteredPacking.length === 0 ? (
            <div className="rounded-2xl border border-[#EBEBEB] p-8 text-center">
              <p className="text-sm font-semibold text-[#222222]">
                No packing items match your filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedAssignee('All');
                  setSelectedCategory('All');
                }}
                className="mt-2 text-xs font-semibold text-[#FF385C] hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#EBEBEB] bg-white divide-y divide-[#EBEBEB]">
              {filteredPacking.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F7F7F7]/50 transition-colors"
                >
                  <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.packed}
                      onChange={() => onTogglePackingItem(item.id)}
                      className="w-4 h-4 rounded accent-[#FF385C] cursor-pointer"
                    />
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium truncate ${
                          item.packed
                            ? 'line-through text-[#717171]'
                            : 'text-[#222222]'
                        }`}
                      >
                        {item.name}
                      </p>
                      <p className="text-xs text-[#717171]">
                        {item.category} · {item.assignee}
                        {item.linkedDayNumber
                          ? ` · Day ${item.linkedDayNumber}`
                          : ''}
                      </p>
                    </div>
                  </label>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdatePackingQty(item.id, -1)}
                      aria-label={`Decrease quantity for ${item.name}`}
                      className="w-7 h-7 rounded-lg border border-[#EBEBEB] flex items-center justify-center text-[#222222] hover:bg-[#F7F7F7] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono-tabular text-xs font-semibold w-6 text-center text-[#222222]">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdatePackingQty(item.id, 1)}
                      aria-label={`Increase quantity for ${item.name}`}
                      className="w-7 h-7 rounded-lg border border-[#EBEBEB] flex items-center justify-center text-[#222222] hover:bg-[#F7F7F7] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Shoppable Missing Gear List */}
      {subTab === 'shopping' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#F7F7F7] border border-[#EBEBEB] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#222222]">
                Missing Gear Linked to Your Itinerary
              </p>
              <p className="text-xs text-[#717171]">
                Existing gear purchases are logged in Budget. Wardrobe search
                items have no fixed price.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenStylistForDay(2)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#EBEBEB] text-xs font-semibold text-[#222222] hover:bg-[#EBEBEB]/50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FF385C]" />
              Find missing gear with AI
            </button>
          </div>

          {choices.some((choice) => choice.status === 'need') && (
            <section className="space-y-3">
              <h2 className="font-display text-lg font-bold">
                Wardrobe pieces to buy
              </h2>
              {choices
                .filter((choice) => choice.status === 'need')
                .map((choice) => (
                  <div
                    key={choice.travelerId + choice.key}
                    className="rounded-2xl border border-[#EBEBEB] bg-white p-4"
                  >
                    <p className="text-xs text-[#717171]">
                      For {travelerName(choice.travelerId)} · Price varies by
                      retailer
                    </p>
                    <h3 className="font-display font-bold mt-1">
                      {choice.name}
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {retailerSearchUrls(choice.name, choice.profile ?? trip.outfitProfiles?.[choice.travelerId] ?? 'men', choice.slot).map((store) => (
                        <a
                          key={store.name}
                          href={store.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-[#ddd] px-3 py-2 text-xs font-semibold hover:border-[#ff385c]"
                        >
                          Search {store.name} ↗
                        </a>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          onSetWardrobeChoice(
                            choice.travelerId,
                            {
                              key: choice.key,
                              name: choice.name,
                              slot: choice.slot,
                              label: '',
                              days: [],
                            },
                            'closet',
                          )
                        }
                        className="rounded-lg bg-[#fff0f2] px-3 py-2 text-xs font-semibold text-[#c62647]"
                      >
                        I have this now
                        </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSetWardrobeChoice(
                            choice.travelerId,
                            {
                              key: choice.key,
                              name: choice.name,
                              slot: choice.slot,
                              label: '',
                              days: [],
                            },
                            null,
                          )
                        }
                        aria-label={`Remove ${choice.name} from ${travelerName(choice.travelerId)}'s wardrobe`}
                        className="rounded-lg border border-[#ddd] px-3 py-2 text-xs font-semibold"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              <p className="text-xs text-[#717171]">
                Retailer links are searches. Purchases and prices are not
                tracked automatically.
              </p>
            </section>
          )}
          <div className="grid grid-cols-1 gap-3">
            {trip.shoppingItems.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  item.purchased
                    ? 'border-[#EBEBEB] bg-[#F7F7F7]/60'
                    : 'border-[#EBEBEB] bg-white'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#717171]">
                    <span className="font-semibold text-[#222222]">
                      {item.retailer}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Day {item.linkedDayNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>For {item.assignee}</span>
                  </div>
                  <h3
                    className={`font-display text-base font-bold ${
                      item.purchased
                        ? 'line-through text-[#717171]'
                        : 'text-[#222222]'
                    }`}
                  >
                    {item.name}
                  </h3>
                  <p className="text-xs text-[#717171]">{item.productNote}</p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <span className="font-mono-tabular text-base font-bold text-[#222222]">
                    {formatMoney(item.priceUsd, trip.displayCurrency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleShoppingPurchased(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      item.purchased
                        ? 'bg-[#008A05]/10 text-[#008A05] border border-[#008A05]/25'
                        : 'bg-[#FF385C] hover:bg-[#E03050] text-white'
                    }`}
                  >
                    {item.purchased ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Purchased (In Budget)
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-3.5 h-3.5" />
                        Mark Purchased
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
