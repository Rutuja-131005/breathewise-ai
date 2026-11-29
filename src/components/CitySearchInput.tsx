import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Search, AlertCircle } from 'lucide-react';
import { searchCities } from '../services/apiClient';
import { PRESET_CITIES } from '../services/storageService';
import type { SelectedLocation } from '../types/breathewise';

interface CitySearchInputProps {
  selectedLocation: SelectedLocation;
  onSelect: (location: SelectedLocation) => void;
  onPendingQueryChange?: (pendingQuery: string) => void;
  compact?: boolean;
  label?: string;
}

export function CitySearchInput({
  selectedLocation,
  onSelect,
  onPendingQueryChange,
  compact = false,
  label = 'Search city (Open-Meteo Geocoding)',
}: CitySearchInputProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SelectedLocation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    onPendingQueryChange?.(query.trim());
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setError('');
      setLoading(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await searchCities(trimmed);
        if (!cancelled) {
          setResults(res.results);
          setOpen(true);
          if (res.results.length === 0) {
            setError(`No matching cities found for "${trimmed}". Try a nearby major city.`);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setResults([]);
          setOpen(true);
          setError(
            err instanceof Error ? err.message : 'Unable to search cities right now.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, onPendingQueryChange]);

  const handleChoose = (loc: SelectedLocation) => {
    onSelect(loc);
    setQuery('');
    onPendingQueryChange?.('');
    setResults([]);
    setError('');
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {!compact && (
        <label className="mb-1.5 block text-xs font-semibold text-on-surface">
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3 h-4 w-4 text-outline"
          aria-hidden="true"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (results.length > 0) {
                handleChoose(results[0]);
              }
            }
          }}
          onFocus={() => {
            if (results.length > 0 || error) setOpen(true);
          }}
          placeholder={`Search city… (Current: ${selectedLocation.name}, ${selectedLocation.countryCode || selectedLocation.country})`}
          aria-label={label}
          className={`w-full rounded-lg border border-outline-variant/80 bg-surface-container-lowest pl-9 pr-9 text-on-surface placeholder:text-outline focus:border-secondary ${
            compact ? 'py-2 text-xs' : 'py-2.5 text-sm'
          }`}
        />
        {loading && (
          <Loader2
            className="absolute right-3 h-4 w-4 animate-spin text-secondary"
            aria-label="Searching cities"
          />
        )}
      </div>

      {/* Quick preset cities */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-on-surface-variant">Quick select:</span>
        {PRESET_CITIES.map((city) => {
          const isCurrent =
            city.name === selectedLocation.name &&
            city.countryCode === selectedLocation.countryCode;
          return (
            <button
              key={`${city.name}-${city.countryCode}`}
              type="button"
              onClick={() => handleChoose(city)}
              className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isCurrent
                  ? 'bg-secondary text-on-secondary'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              {city.name}
            </button>
          );
        })}
      </div>

      {/* Dropdown results */}
      {open && (results.length > 0 || error) && (
        <div
          role="listbox"
          aria-label="Matching cities"
          className="absolute left-0 right-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-outline-variant/70 bg-surface-container-lowest p-1.5 shadow-lg"
        >
          {error ? (
            <div className="flex items-start gap-2 rounded-lg bg-error-container/60 p-3 text-xs text-on-error-container">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : (
            results.map((loc) => (
              <button
                key={`${loc.name}-${loc.latitude}-${loc.longitude}`}
                type="button"
                role="option"
                onClick={() => handleChoose(loc)}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition-colors hover:bg-surface-container-low cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-secondary" aria-hidden="true" />
                  <span className="truncate font-semibold text-on-surface">
                    {loc.name}
                    {loc.admin1 ? `, ${loc.admin1}` : ''}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[11px] text-on-surface-variant">
                  {loc.country} ({loc.latitude.toFixed(2)}, {loc.longitude.toFixed(2)})
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
