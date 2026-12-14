import React, { useEffect, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { KYOTO_CENTER } from '../data/stays';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { CHECK_IN_TIME_OPTIONS, formatDisplayDate } from '@aura-stays/shared';
import { SearchParams } from '@aura-stays/shared';
import { DateRangeCalendar } from './DateRangeCalendar';
import { Icon } from './Icon';

interface SearchEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  searchParams: SearchParams;
  hasMapsApiKey: boolean;
  isLocating: boolean;
  locationError: string | null;
  onRequestCurrentLocation: () => Promise<{ lat: number; lng: number } | null>;
  onApply: (next: SearchParams, triggerLiveSearch?: boolean) => void;
}

const DESTINATIONS = [
  {
    name: 'Kyoto, Japan',
    detail: 'All 8 curated sanctuaries & machiya',
    center: KYOTO_CENTER,
  },
  {
    name: 'Higashiyama & Gion, Kyoto',
    detail: 'Historic lantern quarters & shrines',
    center: { lat: 35.0012, lng: 135.7809 },
  },
  {
    name: 'Arashiyama, Kyoto',
    detail: 'Bamboo groves & Hozu river retreats',
    center: { lat: 35.0138, lng: 135.6725 },
  },
  {
    name: 'Central Nakagyo, Kyoto',
    detail: 'Design studios & cultural hubs',
    center: { lat: 35.0085, lng: 135.7604 },
  },
];

interface LivePlaceAutocompleteBoxProps {
  onSelectPlace: (label: string, center: { lat: number; lng: number }) => void;
}

const LivePlaceAutocompleteBox: React.FC<LivePlaceAutocompleteBoxProps> = ({
  onSelectPlace,
}) => {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const { suggestions, isLoading, resetSession } = useAutocompleteSuggestions(query);

  const handleSelectSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;

    const place = suggestion.placePrediction.toPlace();
    await place.fetchFields({
      fields: ['displayName', 'formattedAddress', 'location'],
    });

    if (place.location) {
      const lat =
        typeof place.location.lat === 'function'
          ? place.location.lat()
          : Number(place.location.lat);
      const lng =
        typeof place.location.lng === 'function'
          ? place.location.lng()
          : Number(place.location.lng);
      const label =
        place.displayName ||
        place.formattedAddress ||
        suggestion.placePrediction.text.text;
      onSelectPlace(label, { lat, lng });
      setQuery(label);
      resetSession();
    }
  };

  return (
    <div className="relative">
      <div className="flex items-center gap-2 bg-surface-container-low border border-outline-variant/60 rounded-xl px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-primary">
        <Icon name="search" className="text-[18px] text-primary shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search any city, neighborhood, or landmark..."
          className="w-full bg-transparent text-sm text-on-surface placeholder:text-outline focus:outline-none"
        />
        {isLoading && (
          <span className="text-[11px] text-on-surface-variant shrink-0">Searching…</span>
        )}
        {query && !isLoading && (
          <button
            type="button"
            aria-label="Clear search text"
            onClick={() => {
              setQuery('');
              resetSession();
            }}
            className="text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <Icon name="close" className="text-[16px]" />
          </button>
        )}
      </div>

      {suggestions.length > 0 && (
        <ul className="mt-1.5 bg-surface-container-lowest border border-outline-variant/50 rounded-xl shadow-lg divide-y divide-surface-container max-h-48 overflow-y-auto">
          {suggestions.map((s, idx) => (
            <li key={idx}>
              <button
                type="button"
                onClick={() => void handleSelectSuggestion(s)}
                className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-surface-container-low flex items-center gap-2.5 cursor-pointer"
              >
                <Icon name="location_on" className="text-[16px] text-primary shrink-0" />
                <span className="truncate text-on-surface font-medium">
                  {s.placePrediction?.text.text}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const SearchEditModal: React.FC<SearchEditModalProps> = ({
  isOpen,
  onClose,
  searchParams,
  hasMapsApiKey,
  isLocating,
  locationError,
  onRequestCurrentLocation,
  onApply,
}) => {
  const [draft, setDraft] = useState<SearchParams>(searchParams);
  const [triggerLiveOnApply, setTriggerLiveOnApply] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(searchParams);
      setTriggerLiveOnApply(false);
    }
  }, [isOpen, searchParams]);

  if (!isOpen) return null;

  const handleUseCurrentLocation = async () => {
    const coords = await onRequestCurrentLocation();
    if (coords) {
      const next: SearchParams = {
        ...draft,
        destination: `Current Location (${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})`,
        center: coords,
        isCurrentLocation: true,
      };
      setDraft(next);
      onApply(next, true);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-inverse-surface/40 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="searchEditTitle"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-lg bg-surface-container-lowest rounded-t-3xl md:rounded-3xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="pt-3 pb-3 px-5 flex flex-col items-center border-b border-surface-container">
          <div className="w-10 h-1 bg-surface-container-highest rounded-full mb-3 md:hidden" />
          <div className="flex items-center justify-between w-full">
            <span className="w-9" />
            <h2 id="searchEditTitle" className="font-display text-lg font-semibold text-on-surface">
              Edit Your Journey
            </h2>
            <button
              type="button"
              aria-label="Close search editor"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface cursor-pointer"
            >
              <Icon name="close" className="text-[18px]" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto px-5 py-4 flex flex-col gap-5">
          {/* Current Location & Google Places Search */}
          <div className="flex flex-col gap-2.5">
            <span className="text-sm font-semibold text-on-surface">
              Location &amp; Nearby Stays
            </span>

            <button
              type="button"
              disabled={isLocating}
              onClick={() => void handleUseCurrentLocation()}
              className="flex items-center gap-3 p-3 rounded-xl bg-primary-fixed/35 hover:bg-primary-fixed/55 text-on-surface transition-colors cursor-pointer disabled:opacity-60 text-left"
            >
              <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
                <Icon name="my_location" className="text-[18px]" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-on-surface">
                  {isLocating ? 'Detecting your current location…' : 'Use Current Location'}
                </p>
                <p className="text-xs text-on-surface-variant truncate">
                  {hasMapsApiKey
                    ? 'Search live stays around your GPS coordinates'
                    : 'Detect GPS coordinates & sort stays by distance'}
                </p>
              </div>
              <Icon name="chevron_right" className="text-[18px] text-primary shrink-0" />
            </button>

            {locationError && (
              <p className="text-xs text-error bg-error-container/40 px-3 py-2 rounded-lg">
                {locationError}
              </p>
            )}

            {hasMapsApiKey && (
              <LivePlaceAutocompleteBox
                onSelectPlace={(label, center) => {
                  setDraft((prev) => ({
                    ...prev,
                    destination: label,
                    center,
                    isCurrentLocation: false,
                  }));
                  setTriggerLiveOnApply(true);
                }}
              />
            )}
          </div>

          {/* Curated Kyoto Destinations */}
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-on-surface">Curated Kyoto Districts</span>
            <div className="flex flex-col gap-2">
              {DESTINATIONS.map((dest) => {
                const selected = draft.destination === dest.name;
                return (
                  <button
                    key={dest.name}
                    type="button"
                    onClick={() => {
                      setDraft((prev) => ({
                        ...prev,
                        destination: dest.name,
                        center: dest.center,
                        isCurrentLocation: false,
                      }));
                      setTriggerLiveOnApply(false);
                    }}
                    className={`flex items-center gap-3 p-3 rounded-xl text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-primary-fixed/40 ring-1 ring-primary text-on-surface'
                        : 'bg-surface-container-low hover:bg-surface-container text-on-surface'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-container-high text-tertiary'
                      }`}
                    >
                      <Icon name="location_on" className="text-[18px]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{dest.name}</p>
                      <p className="text-xs text-on-surface-variant truncate">{dest.detail}</p>
                    </div>
                    {selected && <Icon name="check_circle" className="text-primary text-[18px]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stay Dates */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-on-surface">Stay Dates</span>
              <span className="text-xs text-on-surface-variant tabular-nums">
                {draft.nights} {draft.nights === 1 ? 'night' : 'nights'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="bg-surface-container-low rounded-xl px-3 py-2">
                <p className="text-[11px] text-on-surface-variant">Check-in</p>
                <p className="text-sm font-semibold text-on-surface tabular-nums">
                  {formatDisplayDate(draft.checkIn)}
                </p>
              </div>
              <div className="bg-surface-container-low rounded-xl px-3 py-2">
                <p className="text-[11px] text-on-surface-variant">Check-out</p>
                <p className="text-sm font-semibold text-on-surface tabular-nums">
                  {formatDisplayDate(draft.checkOut)}
                </p>
              </div>
            </div>

            <DateRangeCalendar
              checkIn={draft.checkIn}
              checkOut={draft.checkOut}
              onChange={({ checkIn, checkOut, nights }) =>
                setDraft((prev) => ({ ...prev, checkIn, checkOut, nights }))
              }
            />

            <label className="flex flex-col gap-1 mt-1">
              <span className="text-xs font-semibold text-on-surface">Check-in Time</span>
              <select
                value={draft.checkInTime}
                onChange={(e) => setDraft((prev) => ({ ...prev, checkInTime: e.target.value }))}
                className="bg-surface-container-low border border-outline-variant/50 rounded-xl px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              >
                {CHECK_IN_TIME_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Guests & Rooms */}
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-on-surface">Guests &amp; Rooms</span>
            <div className="bg-surface-container-low rounded-xl divide-y divide-surface-container-high">
              <div className="p-3.5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-on-surface">Guests</p>
                  <p className="text-xs text-on-surface-variant">Adults &amp; companions</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Decrease guests"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, guests: Math.max(1, prev.guests - 1) }))
                    }
                    className="w-9 h-9 rounded-full bg-surface-container-lowest border border-outline-variant/50 flex items-center justify-center text-on-surface hover:bg-surface-container cursor-pointer"
                  >
                    <Icon name="remove" className="text-[18px]" />
                  </button>
                  <span className="w-6 text-center text-sm font-semibold tabular-nums">
                    {draft.guests}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase guests"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, guests: Math.min(8, prev.guests + 1) }))
                    }
                    className="w-9 h-9 rounded-full bg-surface-container-lowest border border-outline-variant/50 flex items-center justify-center text-on-surface hover:bg-surface-container cursor-pointer"
                  >
                    <Icon name="add" className="text-[18px]" />
                  </button>
                </div>
              </div>

              <div className="p-3.5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-on-surface">Rooms / Pavilions</p>
                  <p className="text-xs text-on-surface-variant">Private suites or machiya</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Decrease rooms"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, rooms: Math.max(1, prev.rooms - 1) }))
                    }
                    className="w-9 h-9 rounded-full bg-surface-container-lowest border border-outline-variant/50 flex items-center justify-center text-on-surface hover:bg-surface-container cursor-pointer"
                  >
                    <Icon name="remove" className="text-[18px]" />
                  </button>
                  <span className="w-6 text-center text-sm font-semibold tabular-nums">
                    {draft.rooms}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase rooms"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, rooms: Math.min(4, prev.rooms + 1) }))
                    }
                    className="w-9 h-9 rounded-full bg-surface-container-lowest border border-outline-variant/50 flex items-center justify-center text-on-surface hover:bg-surface-container cursor-pointer"
                  >
                    <Icon name="add" className="text-[18px]" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-surface-container-lowest border-t border-surface-container flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-3 rounded-xl text-sm font-semibold text-on-surface-variant bg-surface-container hover:bg-surface-container-high cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft, triggerLiveOnApply);
              onClose();
            }}
            className="flex-1 bg-primary hover:bg-primary-container text-on-primary py-3 rounded-xl text-sm font-semibold shadow-md active:scale-[0.98] transition-all cursor-pointer"
          >
            Update Search
          </button>
        </div>
      </div>
    </div>
  );
};
