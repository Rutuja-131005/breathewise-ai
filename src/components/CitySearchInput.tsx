import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, Loader2, MapPin, Search } from 'lucide-react';
import { isAbortError, searchCities } from '../services/apiClient';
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
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const pendingCbRef = useRef(onPendingQueryChange);

  useEffect(() => {
    pendingCbRef.current = onPendingQueryChange;
  }, [onPendingQueryChange]);

  const inputId = useId();
  const listboxId = useId();

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    pendingCbRef.current?.(trimmed);

    if (trimmed.length < 2) {
      return;
    }

    const abortController = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await searchCities(trimmed, { signal: abortController.signal });
        if (!abortController.signal.aborted) {
          setResults(res.results);
          setActiveIndex(res.results.length > 0 ? 0 : -1);
          setOpen(true);
          if (res.results.length === 0) {
            setError(`No matching cities found for "${trimmed}". Try a nearby major city.`);
          }
        }
      } catch (err) {
        if (!abortController.signal.aborted && !isAbortError(err)) {
          setResults([]);
          setActiveIndex(-1);
          setOpen(true);
          setError(
            err instanceof Error ? err.message : 'Unable to search cities right now.'
          );
        }
      } finally {
        if (!abortController.signal.aborted) {
          setLoading(false);
        }
      }
    }, 320);

    return () => {
      abortController.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleChoose = (loc: SelectedLocation) => {
    onSelect(loc);
    setQuery('');
    pendingCbRef.current?.('');
    setResults([]);
    setError('');
    setOpen(false);
    setActiveIndex(-1);
  };

  const activeOptionId =
    open && activeIndex >= 0 && results[activeIndex]
      ? `${listboxId}-opt-${activeIndex}`
      : undefined;

  return (
    <div ref={containerRef} className="relative w-full">
      {!compact && (
        <label htmlFor={inputId} className="mb-1.5 block text-xs font-semibold text-on-surface">
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3 h-4 w-4 text-outline"
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && (results.length > 0 || Boolean(error))}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-label={label}
          value={query}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            if (next.trim().length < 2) {
              setResults([]);
              setError('');
              setLoading(false);
              setActiveIndex(-1);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!open && results.length > 0) setOpen(true);
              setActiveIndex((prev) =>
                results.length > 0 ? (prev + 1) % results.length : -1
              );
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((prev) =>
                results.length > 0 ? (prev <= 0 ? results.length - 1 : prev - 1) : -1
              );
            } else if (e.key === 'Escape') {
              setOpen(false);
              setActiveIndex(-1);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const chosen =
                activeIndex >= 0 && results[activeIndex]
                  ? results[activeIndex]
                  : results[0];
              if (chosen) {
                handleChoose(chosen);
              }
            }
          }}
          onFocus={() => {
            if (results.length > 0 || error) setOpen(true);
          }}
          placeholder={`Search city… (Current: ${selectedLocation.name}, ${selectedLocation.countryCode || selectedLocation.country})`}
          className={`w-full rounded-lg border border-outline-variant/80 bg-surface-container-lowest pl-9 pr-9 text-on-surface placeholder:text-on-surface-variant/85 focus:border-secondary ${
            compact ? 'py-2 text-xs' : 'py-2.5 text-sm'
          }`}
        />
        {loading && (
          <span role="status" aria-label="Searching cities" className="absolute right-3">
            <Loader2 className="h-4 w-4 animate-spin text-secondary" aria-hidden="true" />
          </span>
        )}
      </div>

      {/* Quick preset cities */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick select preset cities">
        <span className="text-[11px] font-medium text-on-surface-variant">Quick select:</span>
        {PRESET_CITIES.map((city) => {
          const isCurrent =
            city.name === selectedLocation.name &&
            city.countryCode === selectedLocation.countryCode;
          return (
            <button
              key={`${city.name}-${city.countryCode}`}
              type="button"
              aria-pressed={isCurrent}
              onClick={() => handleChoose(city)}
              className={`inline-flex min-h-7 items-center rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
          id={listboxId}
          role="listbox"
          aria-label="Matching cities"
          className="absolute left-0 right-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-outline-variant/70 bg-surface-container-lowest p-1.5 shadow-lg"
        >
          {error ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg bg-error-container/60 p-3 text-xs text-on-error-container"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : (
            results.map((loc, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={`${loc.name}-${loc.latitude}-${loc.longitude}`}
                  id={`${listboxId}-opt-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleChoose(loc)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    isSelected ? 'bg-surface-container' : 'hover:bg-surface-container-low'
                  }`}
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
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
