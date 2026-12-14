import React, { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { KYOTO_MAP_URL } from '../data/stays';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { Stay } from '@aura-stays/shared';
import { Icon } from './Icon';
import { SafeImage } from './SafeImage';

interface MapOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  stays: Stay[];
  includeTaxes: boolean;
  onOpenDetail: (stay: Stay) => void;
  onReserve: (stay: Stay) => void;
  destination: string;
  center: { lat: number; lng: number };
  focusedStay?: Stay | null;
  currentLocation: { lat: number; lng: number } | null;
  hasMapsApiKey: boolean;
  isLocating: boolean;
  isSearchingPlaces: boolean;
  placesSearchError: string | null;
  onUseCurrentLocation: () => void;
  onSearchArea: (center: { lat: number; lng: number }, radiusMeters: number) => void;
  onSelectSearchedPlace: (label: string, center: { lat: number; lng: number }) => void;
}

interface LiveMapCanvasProps {
  stays: Stay[];
  selectedStayId: string;
  onSelectStay: (id: string) => void;
  includeTaxes: boolean;
  center: { lat: number; lng: number };
  focusedStayId?: string | null;
  currentLocation: { lat: number; lng: number } | null;
  onSearchArea: (center: { lat: number; lng: number }, radiusMeters: number) => void;
  isSearchingPlaces: boolean;
}

const LiveMapCanvas: React.FC<LiveMapCanvasProps> = ({
  stays,
  selectedStayId,
  onSelectStay,
  includeTaxes,
  center,
  focusedStayId,
  currentLocation,
  onSearchArea,
  isSearchingPlaces,
}) => {
  const map = useMap();
  const geometryLib = useMapsLibrary('geometry');

  useEffect(() => {
    if (map) {
      map.panTo(center);
      if (focusedStayId) {
        map.setZoom(15);
      }
    }
  }, [map, center.lat, center.lng, focusedStayId]);

  const handleSearchThisArea = () => {
    if (!map) return;
    const mapCenter = map.getCenter();
    const bounds = map.getBounds();
    if (!mapCenter) return;

    let radiusMeters = 5000;
    if (bounds && geometryLib) {
      const ne = bounds.getNorthEast();
      const sw = bounds.getSouthWest();
      const diameter = geometryLib.spherical.computeDistanceBetween(ne, sw);
      radiusMeters = Math.min(Math.max(diameter / 2, 1000), 50000);
    }

    onSearchArea(
      { lat: mapCenter.lat(), lng: mapCenter.lng() },
      radiusMeters
    );
  };

  return (
    <>
      <GoogleMap
        defaultCenter={center}
        defaultZoom={13}
        mapId="DEMO_MAP_ID"
        gestureHandling="greedy"
        disableDefaultUI={false}
        streetViewControl={false}
        mapTypeControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        {/* User current GPS location pin */}
        {currentLocation && (
          <AdvancedMarker position={currentLocation} title="Your current location">
            <div className="w-5 h-5 rounded-full bg-blue-600 border-2 border-white shadow-lg ring-4 ring-blue-500/25" />
          </AdvancedMarker>
        )}

        {/* Stay markers */}
        {stays.map((stay) => {
          const isSelected = selectedStayId === stay.id;
          const nightly = includeTaxes
            ? Math.round(stay.pricePerNight * (1 + stay.taxRate))
            : stay.pricePerNight;

          const label = stay.isLivePlaceResult
            ? stay.rating > 0
              ? `★ ${stay.rating.toFixed(1)}`
              : 'Stay'
            : `$${nightly}`;

          return (
            <AdvancedMarker
              key={stay.id}
              position={stay.coords}
              title={stay.name}
              zIndex={isSelected ? 30 : 10}
              onClick={() => onSelectStay(stay.id)}
            >
              <button
                type="button"
                className={`px-3 py-1.5 rounded-full text-xs font-bold shadow-lg flex items-center gap-1 cursor-pointer transition-transform tabular-nums ${
                  isSelected
                    ? 'bg-primary text-on-primary scale-115 ring-2 ring-surface-container-lowest'
                    : 'bg-inverse-surface text-inverse-on-surface hover:scale-105'
                }`}
              >
                <span>{label}</span>
              </button>
            </AdvancedMarker>
          );
        })}
      </GoogleMap>

      {/* Search This Area CTA */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20">
        <button
          type="button"
          disabled={isSearchingPlaces}
          onClick={handleSearchThisArea}
          className="bg-surface-container-lowest/95 hover:bg-surface-container-lowest text-on-surface px-4 py-2 rounded-full text-xs font-semibold shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-60 border border-outline-variant/40 whitespace-nowrap"
        >
          <Icon name="travel_explore" className="text-[16px] text-primary" />
          <span>{isSearchingPlaces ? 'Searching area…' : 'Search this area'}</span>
        </button>
      </div>
    </>
  );
};

interface MapSearchBarProps {
  onSelectSearchedPlace: (label: string, center: { lat: number; lng: number }) => void;
}

const MapSearchBar: React.FC<MapSearchBarProps> = ({ onSelectSearchedPlace }) => {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const { suggestions, resetSession } = useAutocompleteSuggestions(query);

  const handlePick = async (s: google.maps.places.AutocompleteSuggestion) => {
    if (!placesLib || !s.placePrediction) return;
    const place = s.placePrediction.toPlace();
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
        place.displayName || place.formattedAddress || s.placePrediction.text.text;
      setQuery(label);
      resetSession();
      onSelectSearchedPlace(label, { lat, lng });
    }
  };

  return (
    <div className="relative flex-1 max-w-sm">
      <div className="flex items-center gap-1.5 bg-surface-container-low rounded-full px-3 py-1.5 border border-outline-variant/40">
        <Icon name="search" className="text-[16px] text-primary shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search city or neighborhood..."
          className="w-full bg-transparent text-xs text-on-surface placeholder:text-outline focus:outline-none"
        />
      </div>
      {suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 mt-1.5 bg-surface-container-lowest rounded-xl shadow-xl border border-outline-variant/40 divide-y divide-surface-container max-h-56 overflow-y-auto z-40">
          {suggestions.map((s, idx) => (
            <li key={idx}>
              <button
                type="button"
                onClick={() => void handlePick(s)}
                className="w-full text-left px-3 py-2 text-xs hover:bg-surface-container-low flex items-center gap-2 cursor-pointer"
              >
                <Icon name="location_on" className="text-[15px] text-primary shrink-0" />
                <span className="truncate">{s.placePrediction?.text.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const MapOverlay: React.FC<MapOverlayProps> = ({
  isOpen,
  onClose,
  stays,
  includeTaxes,
  onOpenDetail,
  onReserve,
  destination,
  center,
  focusedStay = null,
  currentLocation,
  hasMapsApiKey,
  isLocating,
  isSearchingPlaces,
  placesSearchError,
  onUseCurrentLocation,
  onSearchArea,
  onSelectSearchedPlace,
}) => {
  const effectiveStays = React.useMemo(() => {
    if (focusedStay && !stays.some((s) => s.id === focusedStay.id)) {
      return [focusedStay, ...stays];
    }
    return stays;
  }, [stays, focusedStay]);

  const [selectedStayId, setSelectedStayId] = useState<string>(
    focusedStay?.id ?? effectiveStays[0]?.id ?? ''
  );
  const [mapBgError, setMapBgError] = useState(false);

  useEffect(() => {
    if (isOpen && focusedStay) {
      setSelectedStayId(focusedStay.id);
    }
  }, [isOpen, focusedStay]);

  useEffect(() => {
    if (effectiveStays.length > 0 && !effectiveStays.some((s) => s.id === selectedStayId)) {
      setSelectedStayId(effectiveStays[0].id);
    }
  }, [effectiveStays, selectedStayId]);

  if (!isOpen) return null;

  const selectedStay =
    effectiveStays.find((s) => s.id === selectedStayId) ?? effectiveStays[0];
  const cityLabel = destination.split(',')[0] || 'Kyoto';

  const clampShift = (val: number) => Math.max(-9.5, Math.min(9.5, val));
  const fallbackTransform =
    !hasMapsApiKey && focusedStay
      ? `scale(1.25) translate(${clampShift((50 - focusedStay.mapPosition.leftPercent) * 0.45)}%, ${clampShift((50 - focusedStay.mapPosition.topPercent) * 0.45)}%)`
      : undefined;

  return (
    <div className="fixed inset-x-0 bottom-0 top-16 z-40 bg-surface flex flex-col">
      {/* Map Header */}
      <div className="px-4 sm:px-6 py-2.5 flex items-center justify-between gap-2 bg-surface-container-lowest shadow-sm z-20">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <Icon name="explore" className="text-primary text-[20px] shrink-0" />
          <span className="text-sm font-semibold text-on-surface truncate max-w-[140px] sm:max-w-none">
            {focusedStay ? focusedStay.neighborhood : cityLabel}
          </span>
          <span className="text-xs text-on-surface-variant tabular-nums hidden sm:inline">
            · {effectiveStays.length} {effectiveStays.length === 1 ? 'stay' : 'stays'}
          </span>
        </div>

        {hasMapsApiKey && <MapSearchBar onSelectSearchedPlace={onSelectSearchedPlace} />}

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isLocating}
            onClick={onUseCurrentLocation}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary-fixed/45 hover:bg-primary-fixed text-on-primary-fixed text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Icon name="my_location" className="text-[15px] text-primary" />
            <span className="hidden xs:inline">
              {isLocating ? 'Locating…' : 'Near me'}
            </span>
          </button>

          <button
            type="button"
            aria-label="Close map"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface transition-colors cursor-pointer"
          >
            <Icon name="close" className="text-[18px]" />
          </button>
        </div>
      </div>

      {/* Interactive Map Canvas */}
      <div className="flex-1 w-full relative overflow-hidden bg-[#ebe7e0]">
        {hasMapsApiKey ? (
          <LiveMapCanvas
            stays={effectiveStays}
            selectedStayId={selectedStayId}
            onSelectStay={setSelectedStayId}
            includeTaxes={includeTaxes}
            center={center}
            focusedStayId={focusedStay?.id ?? null}
            currentLocation={currentLocation}
            onSearchArea={onSearchArea}
            isSearchingPlaces={isSearchingPlaces}
          />
        ) : (
          <>
            <div
              className="w-full h-full relative transition-transform duration-500 ease-out"
              style={fallbackTransform ? { transform: fallbackTransform } : undefined}
            >
              {!mapBgError ? (
                <img
                  src={KYOTO_MAP_URL}
                  alt={`${cityLabel} map`}
                  referrerPolicy="no-referrer"
                  onError={() => setMapBgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full relative bg-[#ede9e1]">
                  <svg
                    aria-hidden="true"
                    className="w-full h-full opacity-55"
                    viewBox="0 0 800 600"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M 460 0 C 440 160, 485 320, 445 600"
                      fill="none"
                      stroke="#b7d2cf"
                      strokeWidth="22"
                    />
                    <path
                      d="M 0 180 L 800 180 M 0 320 L 800 320 M 0 460 L 800 460 M 220 0 L 220 600 M 380 0 L 380 600 M 580 0 L 580 600"
                      stroke="#d6cfc4"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
              )}

              {effectiveStays.map((stay) => {
                const isSelected = selectedStay?.id === stay.id;
                const nightly = includeTaxes
                  ? Math.round(stay.pricePerNight * (1 + stay.taxRate))
                  : stay.pricePerNight;

                return (
                  <button
                    key={stay.id}
                    type="button"
                    onClick={() => setSelectedStayId(stay.id)}
                    style={{
                      top: `${stay.mapPosition.topPercent}%`,
                      left: `${stay.mapPosition.leftPercent}%`,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1.5 rounded-full text-xs font-bold shadow-lg flex items-center gap-1 cursor-pointer transition-all tabular-nums ${
                      isSelected
                        ? 'bg-primary text-on-primary scale-115 z-20 ring-4 ring-primary/30'
                        : 'bg-inverse-surface text-inverse-on-surface hover:scale-105 z-10'
                    }`}
                  >
                    <span>${nightly}</span>
                  </button>
                );
              })}
            </div>

            {/* Curated map mode notice */}
            <div className="absolute top-3 left-3 right-3 sm:right-auto sm:max-w-md bg-surface-container-lowest/95 backdrop-blur-md px-3.5 py-2.5 rounded-xl text-xs text-on-surface-variant shadow-md border border-outline-variant/40 z-20">
              {focusedStay ? (
                <span>
                  Centered on <strong className="text-on-surface">{focusedStay.name}</strong> in{' '}
                  {focusedStay.neighborhood}.
                </span>
              ) : currentLocation ? (
                <span>
                  Current location detected ({currentLocation.lat.toFixed(3)},{' '}
                  {currentLocation.lng.toFixed(3)}) — stays sorted by distance.
                </span>
              ) : (
                <span>
                  Showing curated Kyoto map view. Tap a price pin to preview or reserve a stay.
                </span>
              )}
            </div>
          </>
        )}

        {placesSearchError && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 bg-error-container text-on-error-container px-3.5 py-2 rounded-xl text-xs font-medium shadow-md z-30">
            {placesSearchError}
          </div>
        )}

        {/* Bottom Card Slider Preview */}
        {selectedStay ? (
          <div className="absolute bottom-20 md:bottom-6 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[440px] bg-surface-container-lowest/95 backdrop-blur-md p-3 rounded-2xl shadow-xl flex items-center gap-3.5 border border-outline-variant/30 z-30">
            <button
              type="button"
              onClick={() => onOpenDetail(selectedStay)}
              className="w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-surface-container cursor-pointer"
            >
              <SafeImage
                src={selectedStay.images[0]}
                fallbackSrc={selectedStay.fallbackImage}
                alt={selectedStay.name}
                className="w-full h-full object-cover"
              />
            </button>
            <div
              onClick={() => onOpenDetail(selectedStay)}
              className="flex-1 min-w-0 cursor-pointer"
            >
              <h3 className="font-display text-base font-semibold text-on-surface truncate">
                {selectedStay.name}
              </h3>
              <p className="text-xs text-on-surface-variant truncate mt-0.5">
                {selectedStay.neighborhood}
                {selectedStay.rating > 0 ? ` • ★ ${selectedStay.rating.toFixed(2)}` : ''}
              </p>
              {selectedStay.isLivePlaceResult ? (
                <p className="text-xs font-semibold text-primary mt-1">
                  Live Google Maps Place
                </p>
              ) : (
                <p className="text-sm font-bold text-primary mt-1 tabular-nums">
                  $
                  {(includeTaxes
                    ? Math.round(selectedStay.pricePerNight * (1 + selectedStay.taxRate))
                    : selectedStay.pricePerNight
                  ).toLocaleString()}{' '}
                  <span className="text-xs text-on-surface-variant font-normal">/ night</span>
                </p>
              )}
            </div>
            {selectedStay.isLivePlaceResult && selectedStay.googleMapsURI ? (
              <a
                href={selectedStay.googleMapsURI}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold px-3.5 py-2.5 rounded-lg shrink-0 shadow-sm inline-flex items-center gap-1"
              >
                <span>Maps</span>
                <Icon name="open_in_new" className="text-[14px]" />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onReserve(selectedStay)}
                className="bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold px-3.5 py-2.5 rounded-lg shrink-0 shadow-sm cursor-pointer active:scale-95 transition-all"
              >
                Reserve
              </button>
            )}
          </div>
        ) : (
          <div className="absolute bottom-24 inset-x-4 sm:max-w-sm sm:mx-auto bg-surface-container-lowest/95 backdrop-blur-md p-4 rounded-2xl shadow-xl text-center z-30">
            <p className="text-sm font-semibold text-on-surface">No stays found here</p>
            <p className="text-xs text-on-surface-variant mt-1">
              Pan the map and tap Search this area, or adjust your filters.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
