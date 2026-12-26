export type AcType = 'AC' | 'NON_AC';
export type BusCategory = 'SEATER' | 'SLEEPER' | 'SEMI_SLEEPER';
export type TimeSlot = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT';
export type SortBy = 'earliest' | 'cheapest' | 'rating' | 'fastest';

export interface City {
  id: string;
  name: string;
  state: string;
  code: string;
}

export interface PopularRoute {
  id: string;
  from: string;
  fromCode: string;
  to: string;
  toCode: string;
  distanceKm: number;
  durationMins: number;
  startingFare: number;
  upcomingCount: number;
  defaultDate: string;
  defaultDateDisplay: string;
}

export interface RouteStop {
  id: string;
  name: string;
  landmark: string;
  timeIST: string;
}

export interface ScheduleResult {
  id: string;
  status: 'ACTIVE' | 'DELAYED' | 'CANCELLED';
  route: {
    id: string;
    from: string;
    fromCode: string;
    to: string;
    toCode: string;
    distanceKm: number;
    durationMins: number;
  };
  bus: {
    id: string;
    operatorName: string;
    busNumber: string;
    busName: string;
    acType: AcType;
    category: BusCategory;
    layoutCode: string;
    totalSeats: number;
    amenities: string[];
    ratingAvg: number;
    ratingCount: number;
  };
  departureAt: string;
  arrivalAt: string;
  departureDateIST: string;
  arrivalDateIST: string;
  departureTimeIST: string;
  arrivalTimeIST: string;
  nextDayArrival: boolean;
  timeSlot: TimeSlot;
  baseFare: number;
  gstPercent: number;
  gstAmount: number;
  totalPerSeat: number;
  availableSeats: number;
  totalSeats: number;
  boardingPoints: RouteStop[];
  droppingPoints: RouteStop[];
}

export interface SearchMeta {
  from: string;
  to: string;
  date: string;
  dateDisplay: string;
  totalBeforeFilters: number;
  totalMatching: number;
  priceRange: { min: number; max: number };
  gstConfig: { acGstPercent: number; nonAcGstPercent: number };
  alternateDates: Array<{ date: string; dateDisplay: string; count: number }>;
  hasReverseRoute: boolean;
  reason:
    | 'OK'
    | 'FILTERED_OUT'
    | 'NO_ROUTE'
    | 'NO_SCHEDULES_ON_DATE'
    | 'PAST_DATE'
    | 'SAME_CITY'
    | 'INVALID_CITY';
}

export interface SearchFiltersState {
  acType: 'ALL' | AcType;
  categories: BusCategory[];
  timeSlots: TimeSlot[];
  maxPrice: number | null;
  sortBy: SortBy;
}
