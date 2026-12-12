import type {
  BudgetExpense,
  BudgetSummary,
  CurrencyCode,
  ExpenseCategory,
  ReadinessBreakdown,
  SettlementTransfer,
  Trip,
  TripDay,
} from '../types/trip';

const USD_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  MYR: 4.45,
  INR: 84.5,
  EUR: 0.92,
  GBP: 0.79,
  SGD: 1.34,
};

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: '$',
  MYR: 'RM ',
  INR: '₹',
  EUR: '€',
  GBP: '£',
  SGD: 'S$',
};

export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode
): number {
  if (from === to) return Math.round(amount * 100) / 100;
  const usdAmount = amount / USD_RATES[from];
  return Math.round(usdAmount * USD_RATES[to] * 100) / 100;
}

export function formatMoney(amountUsd: number, currency: CurrencyCode): string {
  const converted = convertCurrency(amountUsd, 'USD', currency);
  const abs = Math.abs(converted);
  const rounded = currency === 'INR' || currency === 'MYR' ? Math.round(abs) : Math.round(abs);
  const formatted = rounded.toLocaleString('en-US');
  const sign = converted < 0 ? '-' : '';
  return `${sign}${CURRENCY_SYMBOLS[currency]}${formatted}`;
}

export function calculateReadinessScore(trip: Trip): ReadinessBreakdown {
  const docsTotal = trip.documents.length;
  const docsDone = trip.documents.filter((d) => d.completed).length;
  const docsPct = docsTotal === 0 ? 100 : Math.round((docsDone / docsTotal) * 100);

  const bookingsTotal = trip.bookings.length;
  const bookingsDone = trip.bookings.filter((b) => b.status === 'Confirmed').length;
  const bookingsPct =
    bookingsTotal === 0 ? 100 : Math.round((bookingsDone / bookingsTotal) * 100);

  const wardrobeChoices = trip.wardrobeChoices ?? [];
  const packingTotal = trip.packingItems.length + wardrobeChoices.length;
  const packingDone = trip.packingItems.filter((p) => p.packed).length +
    wardrobeChoices.filter((choice) => choice.status === 'closet' && choice.packed).length;
  const packingPct =
    packingTotal === 0 ? 100 : Math.round((packingDone / packingTotal) * 100);

  const outfitsTotal = trip.days.length;
  const outfitsDone = trip.days.filter((d) => d.outfit.finalized).length;
  const outfitsPct =
    outfitsTotal === 0 ? 100 : Math.round((outfitsDone / outfitsTotal) * 100);

  const total = Math.round(
    docsPct * 0.35 + bookingsPct * 0.25 + packingPct * 0.25 + outfitsPct * 0.15
  );

  return {
    total: Math.max(0, Math.min(100, total)),
    docsPct,
    bookingsPct,
    packingPct,
    outfitsPct,
    docsDone,
    docsTotal,
    bookingsDone,
    bookingsTotal,
    packingDone,
    packingTotal,
    outfitsDone,
    outfitsTotal,
  };
}

export function calculateBudgetSummary(trip: Trip): BudgetSummary {
  const categories: ExpenseCategory[] = [
    'Flights',
    'Stays',
    'Food',
    'Activities',
    'Gear & Shopping',
    'Transit',
  ];

  const categoryTotals: Record<
    ExpenseCategory,
    { plannedUsd: number; actualUsd: number }
  > = {
    Flights: { plannedUsd: 0, actualUsd: 0 },
    Stays: { plannedUsd: 0, actualUsd: 0 },
    Food: { plannedUsd: 0, actualUsd: 0 },
    Activities: { plannedUsd: 0, actualUsd: 0 },
    'Gear & Shopping': { plannedUsd: 0, actualUsd: 0 },
    Transit: { plannedUsd: 0, actualUsd: 0 },
  };

  let totalPlannedUsd = 0;
  let totalActualUsd = 0;

  const paidMap: Record<string, number> = {};
  const shareMap: Record<string, number> = {};
  for (const c of trip.companions) {
    paidMap[c.name] = 0;
    shareMap[c.name] = 0;
  }

  for (const exp of trip.expenses) {
    totalPlannedUsd += exp.plannedUsd;
    totalActualUsd += exp.actualUsd;

    if (categories.includes(exp.category)) {
      categoryTotals[exp.category].plannedUsd += exp.plannedUsd;
      categoryTotals[exp.category].actualUsd += exp.actualUsd;
    }

    if (exp.actualUsd > 0) {
      paidMap[exp.paidBy] = (paidMap[exp.paidBy] ?? 0) + exp.actualUsd;
      const splitList =
        exp.splitAmong.length > 0
          ? exp.splitAmong
          : trip.companions.map((c) => c.name);
      const perHead = exp.actualUsd / splitList.length;
      for (const member of splitList) {
        shareMap[member] = (shareMap[member] ?? 0) + perHead;
      }
    }
  }

  const companionBalances = trip.companions.map((c) => {
    const paidUsd = Math.round((paidMap[c.name] ?? 0) * 100) / 100;
    const shareUsd = Math.round((shareMap[c.name] ?? 0) * 100) / 100;
    const netUsd = Math.round((paidUsd - shareUsd) * 100) / 100;
    return { name: c.name, paidUsd, shareUsd, netUsd };
  });

  // Compute greedy minimal settlements
  const debtors = companionBalances
    .filter((b) => b.netUsd < -0.5)
    .map((b) => ({ name: b.name, amount: Math.abs(b.netUsd) }))
    .sort((a, b) => b.amount - a.amount);

  const creditors = companionBalances
    .filter((b) => b.netUsd > 0.5)
    .map((b) => ({ name: b.name, amount: b.netUsd }))
    .sort((a, b) => b.amount - a.amount);

  const settlements: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    if (pay >= 0.5) {
      settlements.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amountUsd: Math.round(pay * 100) / 100,
      });
    }
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount < 0.5) i++;
    if (creditors[j].amount < 0.5) j++;
  }

  const remainingUsd = Math.round((trip.budgetCapUsd - totalActualUsd) * 100) / 100;

  return {
    totalPlannedUsd: Math.round(totalPlannedUsd * 100) / 100,
    totalActualUsd: Math.round(totalActualUsd * 100) / 100,
    budgetCapUsd: trip.budgetCapUsd,
    remainingUsd,
    overBudget: totalActualUsd > trip.budgetCapUsd,
    categoryTotals,
    companionBalances,
    settlements,
  };
}

export function reorderStopInDay(
  days: TripDay[],
  dayIndex: number,
  stopId: string,
  direction: 'up' | 'down'
): TripDay[] {
  return days.map((day, idx) => {
    if (idx !== dayIndex) return day;
    const pos = day.stops.findIndex((s) => s.id === stopId);
    if (pos === -1) return day;
    const target = direction === 'up' ? pos - 1 : pos + 1;
    if (target < 0 || target >= day.stops.length) return day;
    const nextStops = [...day.stops];
    const [moved] = nextStops.splice(pos, 1);
    nextStops.splice(target, 0, moved);
    return { ...day, stops: nextStops };
  });
}

export function moveStopToDay(
  days: TripDay[],
  fromDayIndex: number,
  stopId: string,
  toDayIndex: number
): TripDay[] {
  if (fromDayIndex === toDayIndex) return days;
  if (
    fromDayIndex < 0 ||
    fromDayIndex >= days.length ||
    toDayIndex < 0 ||
    toDayIndex >= days.length
  ) {
    return days;
  }

  const sourceDay = days[fromDayIndex];
  const stop = sourceDay.stops.find((s) => s.id === stopId);
  if (!stop) return days;

  return days.map((day, idx) => {
    if (idx === fromDayIndex) {
      return { ...day, stops: day.stops.filter((s) => s.id !== stopId) };
    }
    if (idx === toDayIndex) {
      return { ...day, stops: [...day.stops, stop] };
    }
    return day;
  });
}

export function toggleShoppingItemPurchased(
  trip: Trip,
  shoppingItemId: string
): Trip {
  const item = trip.shoppingItems.find((s) => s.id === shoppingItemId);
  if (!item) return trip;

  const nextPurchased = !item.purchased;

  const updatedShoppingItems = trip.shoppingItems.map((s) =>
    s.id === shoppingItemId ? { ...s, purchased: nextPurchased } : s
  );

  // Sync to budget ledger (add actual expense on purchase, remove if un-marked)
  let updatedExpenses: BudgetExpense[];
  const existingIdx = trip.expenses.findIndex(
    (e) => e.shoppingItemId === shoppingItemId
  );

  if (nextPurchased) {
    const newExpense: BudgetExpense = {
      id: `exp-shop-${shoppingItemId}`,
      title: `${item.name} (${item.retailer})`,
      category: 'Gear & Shopping',
      plannedUsd: item.priceUsd,
      actualUsd: item.priceUsd,
      paidBy: item.assignee === 'Shared' ? trip.companions[0]?.name ?? 'Alshu' : item.assignee,
      splitAmong:
        item.assignee === 'Shared'
          ? trip.companions.map((c) => c.name)
          : [item.assignee],
      dayNumber: item.linkedDayNumber,
      shoppingItemId,
      status: 'Actual',
    };
    if (existingIdx >= 0) {
      updatedExpenses = trip.expenses.map((e, i) =>
        i === existingIdx ? newExpense : e
      );
    } else {
      updatedExpenses = [newExpense, ...trip.expenses];
    }
  } else {
    updatedExpenses = trip.expenses.filter(
      (e) => e.shoppingItemId !== shoppingItemId
    );
  }

  // If a matching packing item exists, optionally mark it ready/unpacked? Keep packing explicit, or add if missing
  return {
    ...trip,
    shoppingItems: updatedShoppingItems,
    expenses: updatedExpenses,
  };
}

export function forkTrip(trip: Trip): Trip {
  const copySlug = `${trip.slug}-custom-${Date.now().toString().slice(-4)}`;
  return {
    ...JSON.parse(JSON.stringify(trip)),
    id: copySlug,
    slug: copySlug,
    title: `${trip.title} (My Copy)`,
  };
}

export function formatDateRange(startDate: string, endDate: string): string {
  const s = new Date(`${startDate}T00:00:00`);
  const e = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) {
    return `${startDate} – ${endDate}`;
  }
  const sMonth = s.toLocaleDateString('en-US', { month: 'short' });
  const eMonth = e.toLocaleDateString('en-US', { month: 'short' });
  const sDay = s.getDate();
  const eDay = e.getDate();
  if (sMonth === eMonth) {
    return `${sMonth} ${sDay}–${eDay}`;
  }
  return `${sMonth} ${sDay} – ${eMonth} ${eDay}`;
}
