import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Bus,
  Calendar,
  Filter,
  Loader2,
  RotateCcw,
  SearchX,
  X,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { Navbar } from '../components/layout/Navbar';
import { BusResultCard } from '../components/search/BusResultCard';
import { FilterSidebar } from '../components/search/FilterSidebar';
import { SearchHero } from '../components/search/SearchHero';
import {
  City,
  ScheduleResult,
  SearchFiltersState,
  SearchMeta,
  SortBy,
} from '../types/search';
import { addDaysIST, getTodayIST, isoToDDMMYYYY } from '../utils/format';

const DEFAULT_FILTERS: SearchFiltersState = {
  acType: 'ALL',
  categories: [],
  timeSlots: [],
  maxPrice: null,
  sortBy: 'earliest',
};

export const SearchResultsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const from = searchParams.get('from') || 'Bengaluru';
  const to = searchParams.get('to') || 'Mysuru';
  const date = searchParams.get('date') || getTodayIST();

  const [cities, setCities] = useState<City[]>([]);
  const [filters, setFilters] = useState<SearchFiltersState>(DEFAULT_FILTERS);
  const [results, setResults] = useState<ScheduleResult[]>([]);
  const [meta, setMeta] = useState<SearchMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    apiRequest<{ success: true; data: { cities: City[] } }>('/cities', { auth: false })
      .then((res) => setCities(res.data.cities))
      .catch(() => {});
  }, []);

  // Reset filters when changing route/date
  useEffect(() => {
    setFilters(DEFAULT_FILTERS);
  }, [from, to, date]);

  const fetchResults = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        from,
        to,
        date,
        acType: filters.acType,
        sortBy: filters.sortBy,
      });
      if (filters.categories.length > 0) qs.set('categories', filters.categories.join(','));
      if (filters.timeSlots.length > 0) qs.set('timeSlots', filters.timeSlots.join(','));
      if (filters.maxPrice !== null) qs.set('maxPrice', String(filters.maxPrice));

      const res = await apiRequest<{
        success: true;
        data: { results: ScheduleResult[]; meta: SearchMeta };
      }>(`/schedules/search?${qs.toString()}`, { auth: false });

      setResults(res.data.results);
      setMeta(res.data.meta);
    } catch {
      setResults([]);
      setMeta(null);
    } finally {
      setLoading(false);
    }
  }, [from, to, date, filters]);

  useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const updateSearch = (nextFrom: string, nextTo: string, nextDate: string) => {
    setSearchParams({ from: nextFrom, to: nextTo, date: nextDate });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      {/* Compact Modify Search Strip */}
      <section className="bg-gradient-to-r from-violet-700 via-pink-600 to-orange-500 py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          {cities.length > 0 && (
            <SearchHero
              key={`${from}-${to}-${date}`}
              cities={cities}
              initialFrom={from}
              initialTo={to}
              initialDate={date}
              compact
              onSearch={updateSearch}
            />
          )}
        </div>
      </section>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-7">
        {/* Route Heading & Sort Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
              {from}
              <span className="text-pink-500">→</span>
              {to}
            </h1>
            <p className="text-xs sm:text-sm font-semibold text-slate-500 mt-0.5 flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-teal-600" />
              {isoToDDMMYYYY(date)} (IST)
              {meta && !loading && (
                <>
                  <span>•</span>
                  <span className="text-violet-700 font-bold">
                    {meta.totalMatching}{' '}
                    {meta.totalMatching === 1 ? 'bus' : 'buses'} found
                    {meta.totalBeforeFilters !== meta.totalMatching &&
                      ` (of ${meta.totalBeforeFilters})`}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="lg:hidden flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-800 shadow-sm"
            >
              <Filter className="h-4 w-4 text-violet-600" />
              Filters
            </button>

            <div className="flex-1 sm:flex-initial flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm">
              <span className="text-xs font-bold text-slate-500 shrink-0">Sort:</span>
              <select
                value={filters.sortBy}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, sortBy: e.target.value as SortBy }))
                }
                aria-label="Sort buses"
                className="bg-transparent text-sm font-bold text-slate-900 focus:outline-none w-full"
              >
                <option value="earliest">Earliest Departure</option>
                <option value="cheapest">Cheapest Fare</option>
                <option value="rating">Highest Rated</option>
                <option value="fastest">Fastest Route</option>
              </select>
            </div>
          </div>
        </div>

        {/* Main 2-column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-6 items-start">
          {/* Desktop Sidebar */}
          <div className="hidden lg:block sticky top-24">
            <FilterSidebar
              filters={filters}
              priceBounds={meta?.priceRange ?? { min: 200, max: 2500 }}
              onChange={setFilters}
              onReset={() => setFilters((f) => ({ ...DEFAULT_FILTERS, sortBy: f.sortBy }))}
            />
          </div>

          {/* Mobile Filter Drawer */}
          {mobileFiltersOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div
                className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
                onClick={() => setMobileFiltersOpen(false)}
              />
              <div className="relative z-10 w-[85%] max-w-xs h-full bg-slate-50 p-4 overflow-y-auto shadow-2xl">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-extrabold text-slate-900">Filter Buses</span>
                  <button
                    onClick={() => setMobileFiltersOpen(false)}
                    className="p-1.5 rounded-lg bg-white border border-slate-200"
                    aria-label="Close filters"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <FilterSidebar
                  filters={filters}
                  priceBounds={meta?.priceRange ?? { min: 200, max: 2500 }}
                  onChange={setFilters}
                  onReset={() =>
                    setFilters((f) => ({ ...DEFAULT_FILTERS, sortBy: f.sortBy }))
                  }
                />
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="mt-4 w-full py-3 rounded-xl font-bold text-white bg-gradient-to-r from-violet-600 to-teal-500"
                >
                  Show {results.length} Buses
                </button>
              </div>
            </div>
          )}

          {/* Results Column */}
          <div className="space-y-4">
            {loading ? (
              <div className="space-y-4">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-40 rounded-3xl bg-white border border-slate-200/80 animate-pulse p-6 flex items-center justify-center text-slate-400 gap-2"
                  >
                    {i === 0 && (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin text-violet-500" />
                        <span className="text-sm font-bold">Finding the best coaches...</span>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ) : results.length > 0 ? (
              results.map((schedule, i) => (
                <BusResultCard key={schedule.id} schedule={schedule} index={i} />
              ))
            ) : (
              /* Smart "No buses found" Empty State */
              <div className="rounded-3xl bg-white p-8 sm:p-12 text-center border border-slate-200/80 shadow-sm">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-100 via-pink-100 to-orange-100 text-pink-600 mb-4">
                  <SearchX className="h-8 w-8" />
                </div>

                <h2 className="text-2xl font-extrabold text-slate-900">
                  No buses found
                </h2>

                <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
                  {meta?.reason === 'FILTERED_OUT' &&
                    `All ${meta.totalBeforeFilters} buses on ${meta.from} → ${meta.to} (${meta.dateDisplay}) were hidden by your active filters.`}
                  {meta?.reason === 'NO_ROUTE' &&
                    `We don't operate a direct coach from ${from} to ${to} yet. Try another city pair or a popular route.`}
                  {meta?.reason === 'NO_SCHEDULES_ON_DATE' &&
                    `No more buses depart from ${from} to ${to} on ${isoToDDMMYYYY(date)} (IST). Try one of the upcoming dates below!`}
                  {meta?.reason === 'PAST_DATE' &&
                    `You picked a past date (${isoToDDMMYYYY(date)}). Choose today or an upcoming IST date.`}
                  {meta?.reason === 'SAME_CITY' &&
                    'Source and destination cannot be the same city.'}
                  {!meta &&
                    'We could not load schedules right now. Please make sure the API server is running.'}
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  {meta?.reason === 'FILTERED_OUT' && (
                    <button
                      type="button"
                      onClick={() =>
                        setFilters((f) => ({ ...DEFAULT_FILTERS, sortBy: f.sortBy }))
                      }
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-violet-600 to-pink-500 shadow"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Clear All Filters
                    </button>
                  )}

                  {meta?.hasReverseRoute && (
                    <button
                      type="button"
                      onClick={() => updateSearch(to, from, date)}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-pink-500 to-orange-500 shadow"
                    >
                      <ArrowLeftRight className="h-4 w-4" />
                      Search {to} → {from}
                    </button>
                  )}

                  {meta?.alternateDates?.map((alt) => (
                    <button
                      key={alt.date}
                      type="button"
                      onClick={() => updateSearch(from, to, alt.date)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold text-xs text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      {alt.dateDisplay} ({alt.count} buses)
                    </button>
                  ))}

                  {meta?.reason === 'PAST_DATE' && (
                    <button
                      type="button"
                      onClick={() => updateSearch(from, to, addDaysIST(getTodayIST(), 1))}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-bold text-sm text-white bg-teal-600 shadow"
                    >
                      Search Tomorrow
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-bold text-sm text-slate-700 bg-slate-100 hover:bg-slate-200"
                  >
                    <Bus className="h-4 w-4" />
                    Browse Popular Routes
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
