import { useCallback, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Stay } from '@aura-stays/shared';

const FALLBACK_PLACE_IMAGE = '/src/assets/images/kyoto_modern_studio_1795933443571.jpg';

function mapGooglePlaceToStay(place: google.maps.places.Place, idx: number): Stay | null {
  if (!place.location) return null;

  const lat =
    typeof place.location.lat === 'function' ? place.location.lat() : Number(place.location.lat);
  const lng =
    typeof place.location.lng === 'function' ? place.location.lng() : Number(place.location.lng);

  const firstPhoto = place.photos?.[0];
  const photoUri = firstPhoto ? firstPhoto.getURI({ maxWidth: 960, maxHeight: 600 }) : FALLBACK_PLACE_IMAGE;
  const attribution = firstPhoto?.authorAttributions?.[0];

  const rating = typeof place.rating === 'number' ? place.rating : 0;
  const reviewCount = typeof place.userRatingCount === 'number' ? place.userRatingCount : 0;
  const formattedAddress = place.formattedAddress || 'Location verified via Google Maps';

  return {
    id: `gmp-${place.id || idx}`,
    placeId: place.id,
    name: place.displayName || 'Unnamed Stay',
    destination: formattedAddress,
    neighborhood: formattedAddress.split(',')[0] || 'Nearby',
    landmarkDistance: formattedAddress,
    locationIcon: 'location_on',
    architecture: 'Boutique Hotel',
    rating,
    reviewCount,
    pricePerNight: 0,
    taxRate: 0,
    badge: {
      label: 'Google Maps',
      icon: 'pin_drop',
      tone: 'primary',
    },
    freeCancellation: false,
    superhost: false,
    boutiqueSpa: false,
    breakfastIncluded: false,
    amenities: [],
    highlights: [
      { icon: 'verified_user', label: 'Live Google Place' },
      ...(rating > 0 ? [{ icon: 'star', label: `${rating.toFixed(1)} Google Rating` }] : []),
    ],
    images: [photoUri],
    fallbackImage: FALLBACK_PLACE_IMAGE,
    photoTotalLabel: place.photos?.length || 1,
    description: formattedAddress,
    architectNote: 'Place listing retrieved via Google Maps Places API (New).',
    coords: { lat, lng },
    mapPosition: { topPercent: 50, leftPercent: 50 },
    googleMapsURI: place.googleMapsURI ?? undefined,
    photoAttribution: attribution
      ? {
          displayName: attribution.displayName || 'Google Maps contributor',
          uri: attribution.uri ?? undefined,
        }
      : undefined,
    isLivePlaceResult: true,
    rooms: [],
  };
}

export function useNearbyPlacesSearch() {
  const placesLib = useMapsLibrary('places');
  const [livePlaces, setLivePlaces] = useState<Stay[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const searchNearbyLodging = useCallback(
    async (center: { lat: number; lng: number }, radiusMeters = 5000): Promise<Stay[]> => {
      if (!placesLib) {
        setSearchError('Google Places library is not loaded yet.');
        return [];
      }

      setIsSearching(true);
      setSearchError(null);

      try {
        const { Place, SearchNearbyRankPreference } = placesLib;
        const clampedRadius = Math.min(Math.max(radiusMeters, 500), 50000);

        const request: google.maps.places.SearchNearbyRequest = {
          fields: [
            'id',
            'displayName',
            'location',
            'formattedAddress',
            'rating',
            'userRatingCount',
            'photos',
            'googleMapsURI',
          ],
          locationRestriction: {
            center,
            radius: clampedRadius,
          },
          includedPrimaryTypes: ['hotel', 'lodging', 'resort_hotel', 'bed_and_breakfast'],
          maxResultCount: 10,
          rankPreference: SearchNearbyRankPreference.POPULARITY,
          language: 'en-US',
        };

        const { places } = await Place.searchNearby(request);
        const mapped = (places ?? [])
          .map((p, i) => mapGooglePlaceToStay(p, i))
          .filter((item): item is Stay => item !== null);

        setLivePlaces(mapped);
        return mapped;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to fetch nearby stays. Please check your network or API configuration.';
        setSearchError(message);
        setLivePlaces([]);
        return [];
      } finally {
        setIsSearching(false);
      }
    },
    [placesLib]
  );

  const searchLodgingByText = useCallback(
    async (query: string, locationBias?: { lat: number; lng: number }): Promise<Stay[]> => {
      if (!placesLib) {
        setSearchError('Google Places library is not loaded yet.');
        return [];
      }

      setIsSearching(true);
      setSearchError(null);

      try {
        const { Place } = placesLib;
        const request: google.maps.places.SearchByTextRequest = {
          textQuery: query,
          fields: [
            'id',
            'displayName',
            'location',
            'formattedAddress',
            'rating',
            'userRatingCount',
            'photos',
            'googleMapsURI',
          ],
          includedType: 'lodging',
          locationBias,
          maxResultCount: 10,
          language: 'en-US',
        };

        const { places } = await Place.searchByText(request);
        const mapped = (places ?? [])
          .map((p, i) => mapGooglePlaceToStay(p, i))
          .filter((item): item is Stay => item !== null);

        setLivePlaces(mapped);
        return mapped;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to search stays at this location. Please check your network or API configuration.';
        setSearchError(message);
        setLivePlaces([]);
        return [];
      } finally {
        setIsSearching(false);
      }
    },
    [placesLib]
  );

  const clearLivePlaces = useCallback(() => {
    setLivePlaces([]);
    setSearchError(null);
  }, []);

  return {
    livePlaces,
    isSearching,
    searchError,
    searchNearbyLodging,
    searchLodgingByText,
    clearLivePlaces,
  };
}
