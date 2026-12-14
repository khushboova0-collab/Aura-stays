import React, { useEffect, useMemo, useState } from 'react';
import { AmenityKey, FilterState, PropertyArchitecture, Stay } from '@aura-stays/shared';
import { Icon } from './Icon';

interface FilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  filters: FilterState;
  onApply: (next: FilterState) => void;
  allStays: Stay[];
  destination: string;
}

const ARCHITECTURES: { type: PropertyArchitecture; icon: string }[] = [
  { type: 'Boutique Hotel', icon: 'apartment' },
  { type: 'Luxury Ryokan', icon: 'villa' },
  { type: 'Heritage Machiya', icon: 'cottage' },
  { type: 'Design Studio', icon: 'domain' },
];

const RATING_OPTIONS = [
  { label: 'Any', value: 0 },
  { label: '4.0+', value: 4.0 },
  { label: '4.5+', value: 4.5 },
  { label: '4.8+', value: 4.8 },
];

const AMENITY_OPTIONS: AmenityKey[] = [
  'Natural Onsen Bath',
  'Traditional Breakfast',
  'Private Zen Garden',
  'Tea Ceremony Room',
  'Workspace / High Wi-Fi',
];

const HISTOGRAM_BUCKETS = [
  { min: 120, max: 180, heightClass: 'h-3' },
  { min: 180, max: 240, heightClass: 'h-6' },
  { min: 240, max: 300, heightClass: 'h-10' },
  { min: 300, max: 360, heightClass: 'h-14' },
  { min: 360, max: 420, heightClass: 'h-11' },
  { min: 420, max: 480, heightClass: 'h-8' },
  { min: 480, max: 540, heightClass: 'h-4' },
  { min: 540, max: 600, heightClass: 'h-2' },
];

export function filterStaysList(stays: Stay[], f: FilterState): Stay[] {
  return stays.filter((stay) => {
    if (stay.pricePerNight < f.minPrice || stay.pricePerNight > f.maxPrice) return false;
    if (f.architectures.length > 0 && !f.architectures.includes(stay.architecture)) return false;
    if (f.minRating > 0 && stay.rating < f.minRating) return false;
    if (f.freeCancellationOnly && !stay.freeCancellation) return false;
    if (f.boutiqueSpaOnly && !stay.boutiqueSpa) return false;
    if (f.breakfastIncludedOnly && !stay.breakfastIncluded) return false;
    if (f.superhostOnly && !stay.superhost) return false;
    if (f.amenities.length > 0) {
      const hasAll = f.amenities.every((a) => stay.amenities.includes(a));
      if (!hasAll) return false;
    }
    return true;
  });
}

export const DEFAULT_FILTERS: FilterState = {
  minPrice: 120,
  maxPrice: 600,
  architectures: [],
  minRating: 4.5,
  amenities: [],
  freeCancellationOnly: false,
  boutiqueSpaOnly: false,
  breakfastIncludedOnly: false,
  superhostOnly: false,
};

export const FilterModal: React.FC<FilterModalProps> = ({
  isOpen,
  onClose,
  filters,
  onApply,
  allStays,
}) => {
  const [draft, setDraft] = useState<FilterState>(filters);

  useEffect(() => {
    if (isOpen) {
      setDraft(filters);
    }
  }, [isOpen, filters]);

  const matchingCount = useMemo(() => filterStaysList(allStays, draft).length, [allStays, draft]);

  const architectureCounts = useMemo(() => {
    const counts: Record<PropertyArchitecture, number> = {
      'Boutique Hotel': 0,
      'Luxury Ryokan': 0,
      'Heritage Machiya': 0,
      'Design Studio': 0,
    };
    allStays.forEach((s) => {
      counts[s.architecture] += 1;
    });
    return counts;
  }, [allStays]);

  const avgPrice = useMemo(() => {
    const matching = filterStaysList(allStays, draft);
    if (matching.length === 0) return 320;
    const sum = matching.reduce((acc, s) => acc + s.pricePerNight, 0);
    return Math.round(sum / matching.length);
  }, [allStays, draft]);

  if (!isOpen) return null;

  const toggleArchitecture = (arch: PropertyArchitecture) => {
    setDraft((prev) => ({
      ...prev,
      architectures: prev.architectures.includes(arch)
        ? prev.architectures.filter((a) => a !== arch)
        : [...prev.architectures, arch],
    }));
  };

  const toggleAmenity = (amenity: AmenityKey) => {
    setDraft((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(amenity)
        ? prev.amenities.filter((a) => a !== amenity)
        : [...prev.amenities, amenity],
    }));
  };

  const handleReset = () => {
    setDraft({
      ...DEFAULT_FILTERS,
      minRating: 0,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-inverse-surface/40 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="filterModalTitle"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-xl bg-surface-container-lowest rounded-t-3xl md:rounded-3xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Drag handle & Header */}
        <div className="pt-3 pb-3 px-5 flex flex-col items-center border-b border-surface-container">
          <div className="w-10 h-1 bg-surface-container-highest rounded-full mb-3 md:hidden" />
          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              onClick={handleReset}
              className="text-xs font-semibold text-on-surface-variant hover:text-primary transition-colors cursor-pointer py-1 px-2 -ml-2"
            >
              Reset all
            </button>
            <h2
              id="filterModalTitle"
              className="font-display text-lg font-semibold text-on-surface"
            >
              Refine Stays
            </h2>
            <button
              type="button"
              aria-label="Close filters"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface transition-colors cursor-pointer"
            >
              <Icon name="close" className="text-[18px]" />
            </button>
          </div>
        </div>

        {/* Scrollable Filter Content */}
        <div className="overflow-y-auto px-5 py-4 flex flex-col gap-6">
          {/* Nightly Budget */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-baseline">
              <span className="text-sm font-semibold text-on-surface">Nightly Budget</span>
              <span className="text-xs text-on-surface-variant tabular-nums">
                Avg: ${avgPrice}/night
              </span>
            </div>

            {/* Price Histogram */}
            <div className="flex items-end gap-1.5 h-14 pt-3 px-1">
              {HISTOGRAM_BUCKETS.map((bucket) => {
                const inRange =
                  bucket.max >= draft.minPrice && bucket.min <= draft.maxPrice;
                return (
                  <div
                    key={bucket.min}
                    className={`flex-1 rounded-t-sm transition-colors ${bucket.heightClass} ${
                      inRange ? 'bg-primary' : 'bg-surface-container-high'
                    }`}
                  />
                );
              })}
            </div>

            {/* Interactive Range Sliders */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="bg-surface-container-low p-3 rounded-xl flex flex-col gap-1">
                <span className="text-xs text-on-surface-variant">Minimum</span>
                <div className="flex items-center justify-between">
                  <span className="text-lg font-semibold text-on-surface tabular-nums">
                    ${draft.minPrice}
                  </span>
                </div>
                <input
                  type="range"
                  min={120}
                  max={560}
                  step={10}
                  value={draft.minPrice}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setDraft((prev) => ({
                      ...prev,
                      minPrice: Math.min(val, prev.maxPrice - 40),
                    }));
                  }}
                  aria-label="Minimum nightly price"
                  className="w-full accent-primary cursor-pointer"
                />
              </label>

              <label className="bg-surface-container-low p-3 rounded-xl flex flex-col gap-1">
                <span className="text-xs text-on-surface-variant">Maximum</span>
                <div className="flex items-center justify-between">
                  <span className="text-lg font-semibold text-on-surface tabular-nums">
                    ${draft.maxPrice}
                    {draft.maxPrice >= 600 ? '+' : ''}
                  </span>
                </div>
                <input
                  type="range"
                  min={160}
                  max={600}
                  step={10}
                  value={draft.maxPrice}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setDraft((prev) => ({
                      ...prev,
                      maxPrice: Math.max(val, prev.minPrice + 40),
                    }));
                  }}
                  aria-label="Maximum nightly price"
                  className="w-full accent-primary cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Property Architecture */}
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-on-surface">Property Architecture</span>
            <div className="grid grid-cols-2 gap-2.5">
              {ARCHITECTURES.map(({ type, icon }) => {
                const selected = draft.architectures.includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => toggleArchitecture(type)}
                    className={`flex items-center gap-2.5 p-3 rounded-xl text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                    }`}
                  >
                    <Icon
                      name={icon}
                      className={`text-[20px] shrink-0 ${
                        selected ? 'text-on-primary' : 'text-primary'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{type}</p>
                      <p
                        className={`text-xs tabular-nums ${
                          selected ? 'text-on-primary/80' : 'text-on-surface-variant'
                        }`}
                      >
                        {architectureCounts[type]} stays
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Guest Experience Rating */}
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-on-surface">
              Guest Experience Rating
            </span>
            <div className="grid grid-cols-4 gap-2">
              {RATING_OPTIONS.map((opt) => {
                const active = draft.minRating === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, minRating: opt.value }))}
                    className={`py-2.5 rounded-full text-xs font-semibold text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-inverse-surface text-inverse-on-surface'
                        : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Atmosphere & Amenities */}
          <div className="flex flex-col gap-2 pb-2">
            <span className="text-sm font-semibold text-on-surface">
              Atmosphere &amp; Amenities
            </span>
            <div className="flex flex-wrap gap-2">
              {AMENITY_OPTIONS.map((amenity) => {
                const checked = draft.amenities.includes(amenity);
                return (
                  <label
                    key={amenity}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer select-none transition-colors ${
                      checked
                        ? 'bg-primary-fixed/40 text-on-primary-fixed'
                        : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAmenity(amenity)}
                      className="accent-primary w-4 h-4 rounded cursor-pointer"
                    />
                    <span className="text-sm">{amenity}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Apply Footer */}
        <div className="p-4 sm:p-5 bg-surface-container-lowest shadow-[0_-4px_16px_rgba(27,27,30,0.06)] flex items-center justify-between gap-4 border-t border-surface-container">
          <button
            type="button"
            onClick={handleReset}
            className="text-sm font-semibold text-on-surface-variant hover:text-primary underline cursor-pointer py-2 px-1"
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="flex-1 bg-primary hover:bg-primary-container text-on-primary py-3 px-6 rounded-xl text-sm font-semibold shadow-md active:scale-[0.98] transition-all text-center cursor-pointer tabular-nums"
          >
            Show {matchingCount} {matchingCount === 1 ? 'stay' : 'stays'}
          </button>
        </div>
      </div>
    </div>
  );
};
