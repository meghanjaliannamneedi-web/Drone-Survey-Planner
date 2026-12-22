import { useEffect, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { PRESET_SITES } from '../data/presets';
import { searchMapplsLocations, type SearchLocationResult } from '../services/mapplsService';
import type { LatLng } from '../types/survey';

interface LocationSearchProps {
  currentCenter: LatLng;
  hasLiveKey: boolean;
  onSelectLocation: (result: SearchLocationResult) => void;
  placeholder?: string;
}

export function LocationSearch({
  currentCenter,
  hasLiveKey,
  onSelectLocation,
  placeholder = 'Search survey site, city, or landmark...',
}: LocationSearchProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchLocationResult[]>([]);
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    const presetMatches: SearchLocationResult[] = PRESET_SITES.filter(
      (s) =>
        !trimmed ||
        s.name.toLowerCase().includes(trimmed.toLowerCase()) ||
        s.region.toLowerCase().includes(trimmed.toLowerCase()),
    ).map((s) => ({
      id: s.id,
      name: s.name,
      subtitle: `${s.region} · Preset site`,
      location: s.center,
      source: 'preset',
      siteId: s.id,
    }));

    if (!trimmed || !hasLiveKey) {
      setResults(presetMatches);
      setErrorNote(
        !hasLiveKey && trimmed.length >= 2
          ? 'No Mappls key configured — showing built-in survey sites.'
          : null,
      );
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      const { results: live, error } = await searchMapplsLocations(
        trimmed,
        currentCenter,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setLoading(false);
      if (error) {
        setErrorNote(error);
        setResults(presetMatches);
      } else {
        setErrorNote(null);
        setResults([...live, ...presetMatches]);
      }
    }, 320);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, hasLiveKey, currentCenter]);

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex items-center gap-2 rounded-lg border border-[#243245] bg-[#0B1119] px-3 py-2 focus-within:border-[#B7E3A0]/60 transition-colors">
        <Search className="h-4 w-4 shrink-0 text-[#9AA5B4]" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          className="w-full bg-transparent text-sm text-[#F5F7FA] placeholder-[#6F7D8F] focus:outline-none"
          aria-label="Search survey location"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="text-[#9AA5B4] hover:text-[#F5F7FA]"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-72 overflow-y-auto rounded-lg border border-[#243245] bg-[#0D141E] shadow-2xl">
          {loading && (
            <div className="px-3 py-2.5 text-xs text-[#9AA5B4]">Searching Mappls World...</div>
          )}
          {errorNote && (
            <div className="border-b border-[#1D2838] px-3 py-2 text-xs text-amber-300/90">
              {errorNote}
            </div>
          )}
          {!loading && results.length === 0 ? (
            <div className="px-3 py-4 text-xs text-[#9AA5B4]">
              No matching locations found. Try a city name or select a preset site.
            </div>
          ) : (
            <ul className="divide-y divide-[#1A2433]">
              {results.map((item) => (
                <li key={`${item.source}-${item.id}`}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectLocation(item);
                      setQuery(item.name);
                      setOpen(false);
                    }}
                    className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left hover:bg-[#162030] transition-colors"
                  >
                    <MapPin
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        item.source === 'mappls-live' ? 'text-[#B7E3A0]' : 'text-[#7EC4CF]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#F5F7FA]">{item.name}</p>
                      <p className="truncate text-xs text-[#9AA5B4]">
                        {item.subtitle}
                        {item.source === 'mappls-live' ? ' · Mappls Live' : ''}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#7A8899]">
                      {item.location.lat.toFixed(3)}, {item.location.lng.toFixed(3)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
