import type { WardrobeChoice } from "../utils/wardrobe";

export type CurrencyCode = 'USD' | 'MYR' | 'INR' | 'EUR' | 'GBP' | 'SGD';

export type WorkspaceSection =
  | 'overview'
  | 'itinerary'
  | 'outfits'
  | 'bookings'
  | 'budget'
  | 'share';

export type TimeBlock = 'Morning' | 'Afternoon' | 'Evening';

export type BookingCategory = 'Flight' | 'Stay' | 'Transfer' | 'Activity';
export type BookingStatus = 'Confirmed' | 'Pending' | 'Researching';

export type ExpenseCategory =
  | 'Flights'
  | 'Stays'
  | 'Food'
  | 'Activities'
  | 'Gear & Shopping'
  | 'Transit';

export type PackingCategory =
  | 'Clothing'
  | 'Footwear'
  | 'Tech & Gear'
  | 'Toiletries'
  | 'Documents & Money';

export type RetailerName = 'Amazon' | 'Uniqlo' | 'Myntra' | 'Decathlon' | 'Other';

export interface Companion {
  id: string;
  name: string;
  role: 'Organizer' | 'Companion';
  initials: string;
  avatarColor: string;
}

export interface WeatherForecast {
  condition: 'Sunny' | 'Partly Cloudy' | 'Tropical Showers' | 'Clear Evening' | 'Breezy';
  highC: number;
  lowC: number;
  rainChancePct: number;
  humidityPct: number;
  summary: string;
}

export interface ItineraryStop {
  id: string;
  timeBlock: TimeBlock;
  timeLabel: string;
  title: string;
  category: 'Landmark' | 'Food' | 'Stay' | 'Transit' | 'Nature' | 'Activity';
  locationName: string;
  lat: number;
  lng: number;
  transitNote: string;
  bookingRefId?: string;
  estimatedCostUsd: number;
  notes: string;
}

export interface DayOutfit {
  id: string;
  title: string;
  vibe: string;
  top: string;
  bottom: string;
  footwear: string;
  outerwear: string;
  accessory: string;
  dressCodeRule: string;
  imageUrl: string;
  finalized: boolean;
}

export interface TripDay {
  id: string;
  dayNumber: number;
  date: string;
  city: string;
  headline: string;
  color: string;
  heroImageUrl: string;
  weather: WeatherForecast;
  stops: ItineraryStop[];
  outfit: DayOutfit;
}

export interface PackingItem {
  id: string;
  name: string;
  category: PackingCategory;
  quantity: number;
  assignee: string; // companion name or 'Shared'
  packed: boolean;
  linkedDayNumber?: number;
}

export interface ShoppingItem {
  id: string;
  name: string;
  retailer: RetailerName;
  priceUsd: number;
  linkedDayNumber: number;
  assignee: string;
  purchased: boolean;
  productNote: string;
  url?: string;
}

export interface BookingItem {
  id: string;
  title: string;
  category: BookingCategory;
  provider: string;
  pnrCode: string;
  checkInLabel: string;
  checkOutLabel: string;
  location: string;
  status: BookingStatus;
  costUsd: number;
  notes?: string;
}

export interface DocumentItem {
  id: string;
  title: string;
  subtitle: string;
  requiredFor: string;
  dueLabel: string;
  completed: boolean;
  assignee: string;
}

export interface BudgetExpense {
  id: string;
  title: string;
  category: ExpenseCategory;
  plannedUsd: number;
  actualUsd: number;
  paidBy: string; // companion name
  splitAmong: string[]; // companion names
  dayNumber?: number;
  shoppingItemId?: string;
  status: 'Planned' | 'Actual';
}

export interface Trip {
  sharedOutfitOverrides?: Record<string, NonNullable<AIStylistSuggestion['outfitPatch']>>;
  outfitOverrides?: Record<string, Record<string, NonNullable<AIStylistSuggestion['outfitPatch']>>>;
  outfitProfiles?: Record<string, 'men' | 'women'>;
  outfitStyles?: Record<string, 'classic' | 'casual' | 'modest'>;
  id: string;
  slug: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  styleVibe: string;
  coverImageUrl: string;
  budgetCapUsd: number;
  displayCurrency: CurrencyCode;
  companions: Companion[];
  days: TripDay[];
  wardrobeChoices?: WardrobeChoice[];
  packingItems: PackingItem[];
  shoppingItems: ShoppingItem[];
  bookings: BookingItem[];
  documents: DocumentItem[];
  expenses: BudgetExpense[];
}

export interface ReadinessBreakdown {
  total: number;
  docsPct: number;
  bookingsPct: number;
  packingPct: number;
  outfitsPct: number;
  docsDone: number;
  docsTotal: number;
  bookingsDone: number;
  bookingsTotal: number;
  packingDone: number;
  packingTotal: number;
  outfitsDone: number;
  outfitsTotal: number;
}

export interface SettlementTransfer {
  from: string;
  to: string;
  amountUsd: number;
}

export interface BudgetSummary {
  totalPlannedUsd: number;
  totalActualUsd: number;
  budgetCapUsd: number;
  remainingUsd: number;
  overBudget: boolean;
  categoryTotals: Record<ExpenseCategory, { plannedUsd: number; actualUsd: number }>;
  companionBalances: Array<{
    name: string;
    paidUsd: number;
    shareUsd: number;
    netUsd: number; // positive = owed money, negative = owes money
  }>;
  settlements: SettlementTransfer[];
}

export interface AIStylistSuggestion {
  id: string;
  type: 'outfit_swap' | 'missing_gear';
  dayNumber: number;
  title: string;
  rationale: string;
  outfitPatch?: Partial<Pick<DayOutfit, 'top' | 'bottom' | 'footwear' | 'outerwear' | 'accessory' | 'dressCodeRule' | 'title'>>;
  gearItem?: {
    name: string;
    retailer: RetailerName;
    priceUsd: number;
    productNote: string;
    category: PackingCategory;
  };
}
