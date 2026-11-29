import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthView, type AuthMode } from './components/AuthView';
import { BookingsView } from './components/BookingsView';
import { BottomNav } from './components/BottomNav';
import { DEFAULT_FILTERS, FilterModal, filterStaysList } from './components/FilterModal';
import { Header } from './components/Header';
import { Icon } from './components/Icon';
import { MapOverlay } from './components/MapOverlay';
import { ProfileView } from './components/ProfileView';
import { SavedView } from './components/SavedView';
import { SearchEditModal } from './components/SearchEditModal';
import { StayCard } from './components/StayCard';
import { StayDetailModal } from './components/StayDetailModal';
import { BookingModal, type CreateBookingInput } from './components/BookingModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  INITIAL_NOTIFICATIONS,
  KYOTO_CENTER,
  STAYS_DATA,
} from './data/stays';
import { useNearbyPlacesSearch } from './hooks/useNearbyPlacesSearch';
import { addDaysISO, DEFAULT_CHECK_IN_TIME, formatDisplayDate, todayISO } from './lib/date';
import {
  ActiveTab,
  Booking,
  FeedbackChannelPreference,
  FilterState,
  NotificationItem,
  RoomOption,
  SearchParams,
  SimulatedFeedbackDispatch,
  SortOption,
  Stay,
} from './types/stays';

const RAW_MAPS_API_KEY = ((import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '').trim();
const HAS_VALID_MAPS_KEY_FORMAT = /^AIza[0-9A-Za-z_-]{30,}$/.test(RAW_MAPS_API_KEY);

const SORT_LABELS: Record<SortOption, string> = {
  recommended: 'Recommended',
  price_asc: 'Price: Low to High',
  price_desc: 'Price: High to Low',
  rating_desc: 'Top Rated',
  reviews_desc: 'Most Reviewed',
};

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

interface PlacesBridgeProps {
  onReady: (actions: {
    searchNearbyLodging: (
      center: { lat: number; lng: number },
      radiusMeters?: number
    ) => Promise<Stay[]>;
    searchLodgingByText: (
      query: string,
      locationBias?: { lat: number; lng: number }
    ) => Promise<Stay[]>;
    clearLivePlaces: () => void;
  }) => void;
  onStateChange: (state: {
    livePlaces: Stay[];
    isSearching: boolean;
    searchError: string | null;
  }) => void;
}

const LivePlacesBridge: React.FC<PlacesBridgeProps> = ({ onReady, onStateChange }) => {
  const {
    livePlaces,
    isSearching,
    searchError,
    searchNearbyLodging,
    searchLodgingByText,
    clearLivePlaces,
  } = useNearbyPlacesSearch();

  useEffect(() => {
    onReady({ searchNearbyLodging, searchLodgingByText, clearLivePlaces });
  }, [onReady, searchNearbyLodging, searchLodgingByText, clearLivePlaces]);

  useEffect(() => {
    onStateChange({ livePlaces, isSearching, searchError });
  }, [onStateChange, livePlaces, isSearching, searchError]);

  return null;
};

function AuraStaysShell({ hasMapsApiKey }: { hasMapsApiKey: boolean }) {
  const { user: authUser, token: authToken, authFetch, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    window.location.pathname === '/admin' ? 'admin' : 'explore'
  );
  const [authViewMode, setAuthViewMode] = useState<AuthMode | null>(() => {
    const p = window.location.pathname;
    if (p === '/login') return 'login';
    if (p === '/register') return 'register';
    return null;
  });
  const [authPromptNotice, setAuthPromptNotice] = useState<string | null>(null);
  const pendingBookingRef = useRef<{ stay: Stay; room?: RoomOption } | null>(null);

  const [searchParams, setSearchParams] = useState<SearchParams>({
    destination: 'Kyoto, Japan',
    center: KYOTO_CENTER,
    isCurrentLocation: false,
    checkIn: addDaysISO(todayISO(), 14),
    checkOut: addDaysISO(todayISO(), 19),
    checkInTime: DEFAULT_CHECK_IN_TIME,
    nights: 5,
    guests: 2,
    rooms: 1,
  });

  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const [livePlaces, setLivePlaces] = useState<Stay[]>([]);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [placesSearchError, setPlacesSearchError] = useState<string | null>(null);
  const placesActionsRef = useRef<{
    searchNearbyLodging: (
      center: { lat: number; lng: number },
      radiusMeters?: number
    ) => Promise<Stay[]>;
    searchLodgingByText: (
      query: string,
      locationBias?: { lat: number; lng: number }
    ) => Promise<Stay[]>;
    clearLivePlaces: () => void;
  } | null>(null);

  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [sortOption, setSortOption] = useState<SortOption>('recommended');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [includeTaxes, setIncludeTaxes] = useState(true);

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('aura_stays_favorites');
      return saved ? JSON.parse(saved) : ['celestine-higashiyama'];
    } catch {
      return ['celestine-higashiyama'];
    }
  });

  const [bookings, setBookings] = useState<Booking[]>([]);

  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);

  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapFocusStay, setMapFocusStay] = useState<Stay | null>(null);
  const [searchEditOpen, setSearchEditOpen] = useState(false);
  const [detailStay, setDetailStay] = useState<Stay | null>(() => {
    try {
      const stayId = new URLSearchParams(window.location.search).get('stay');
      return stayId ? STAYS_DATA.find((s) => s.id === stayId) ?? null : null;
    } catch {
      return null;
    }
  });
  const [bookingStay, setBookingStay] = useState<Stay | null>(null);
  const [bookingRoom, setBookingRoom] = useState<RoomOption | null>(null);
  const [initialFeedbackBookingId, setInitialFeedbackBookingId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('feedback');
    } catch {
      return null;
    }
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const sortDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePopState = () => {
      const p = window.location.pathname;
      if (p === '/login') {
        setAuthViewMode('login');
      } else if (p === '/register') {
        setAuthViewMode('register');
      } else {
        setAuthViewMode(null);
        setActiveTab(p === '/admin' ? 'admin' : 'explore');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('aura_stays_favorites', JSON.stringify(favorites));
    } catch {
      // Ignore storage quota issues
    }
  }, [favorites]);

  // Redirect away from authenticated tabs when logged out
  useEffect(() => {
    if (!authUser && (activeTab === 'saved' || activeTab === 'bookings' || activeTab === 'profile')) {
      setActiveTab('explore');
    }
  }, [authUser, activeTab]);

  // Open Bookings feedback modal automatically if ?feedback=<id> is present and signed in
  useEffect(() => {
    if (initialFeedbackBookingId && authUser) {
      setActiveTab('bookings');
    }
  }, [initialFeedbackBookingId, authUser]);

  // Sync bookings & favorites from PostgreSQL whenever signed in
  useEffect(() => {
    if (!authToken) {
      setBookings([]);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const [bkRes, favRes] = await Promise.all([
          authFetch('/api/bookings'),
          authFetch('/api/favorites'),
        ]);
        if (!cancelled && bkRes.ok) {
          const bkData = await bkRes.json();
          if (Array.isArray(bkData?.bookings)) {
            setBookings(bkData.bookings);
          }
        }
        if (!cancelled && favRes.ok) {
          const favData = await favRes.json();
          if (Array.isArray(favData?.stayIds) && favData.stayIds.length > 0) {
            setFavorites(favData.stayIds);
          }
        }
      } catch {
        // Keep existing state if sync request is interrupted
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authToken, authFetch]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (sortDropdownRef.current && !sortDropdownRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false);
      }
    };
    if (sortMenuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [sortMenuOpen]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const handlePlacesBridgeReady = useCallback(
    (actions: {
      searchNearbyLodging: (
        center: { lat: number; lng: number },
        radiusMeters?: number
      ) => Promise<Stay[]>;
      searchLodgingByText: (
        query: string,
        locationBias?: { lat: number; lng: number }
      ) => Promise<Stay[]>;
      clearLivePlaces: () => void;
    }) => {
      placesActionsRef.current = actions;
    },
    []
  );

  const handlePlacesStateChange = useCallback(
    (state: {
      livePlaces: Stay[];
      isSearching: boolean;
      searchError: string | null;
    }) => {
      setLivePlaces(state.livePlaces);
      setIsSearchingPlaces(state.isSearching);
      setPlacesSearchError(state.searchError);
    },
    []
  );

  const requestCurrentLocation = useCallback((): Promise<{ lat: number; lng: number } | null> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        const msg = 'Geolocation is not supported by your browser.';
        setLocationError(msg);
        showToast(msg);
        resolve(null);
        return;
      }

      setIsLocating(true);
      setLocationError(null);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          setCurrentLocation(coords);
          setIsLocating(false);
          resolve(coords);
        },
        (err) => {
          setIsLocating(false);
          const msg =
            err.code === err.PERMISSION_DENIED
              ? 'Location permission denied. Enable location access to search nearby.'
              : 'Unable to detect your current location.';
          setLocationError(msg);
          showToast(msg);
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    });
  }, [showToast]);

  const handleUseCurrentLocation = useCallback(async () => {
    const coords = await requestCurrentLocation();
    if (!coords) return;

    setMapFocusStay(null);
    setSearchParams((prev) => ({
      ...prev,
      destination: `Current Location (${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})`,
      center: coords,
      isCurrentLocation: true,
    }));

    if (hasMapsApiKey && placesActionsRef.current) {
      const results = await placesActionsRef.current.searchNearbyLodging(coords, 5000);
      if (results.length > 0) {
        showToast(`Found ${results.length} stays near your location`);
      } else {
        showToast('Centered on your location. Try panning or expanding the map.');
      }
    } else {
      showToast('Location detected. Sorted stays by distance.');
    }
  }, [hasMapsApiKey, requestCurrentLocation, showToast]);

  const handleSearchArea = useCallback(
    async (center: { lat: number; lng: number }, radiusMeters: number) => {
      setMapFocusStay(null);
      setSearchParams((prev) => ({
        ...prev,
        center,
      }));
      if (hasMapsApiKey && placesActionsRef.current) {
        const results = await placesActionsRef.current.searchNearbyLodging(center, radiusMeters);
        if (results.length > 0) {
          showToast(`Found ${results.length} stays in this area`);
        } else {
          showToast('No lodging results found in this map area.');
        }
      }
    },
    [hasMapsApiKey, showToast]
  );

  const handleSelectSearchedPlace = useCallback(
    async (label: string, center: { lat: number; lng: number }) => {
      setMapFocusStay(null);
      setSearchParams((prev) => ({
        ...prev,
        destination: label,
        center,
        isCurrentLocation: false,
      }));
      if (hasMapsApiKey && placesActionsRef.current) {
        const results = await placesActionsRef.current.searchNearbyLodging(center, 5000);
        if (results.length > 0) {
          showToast(`Showing ${results.length} stays near ${label}`);
        }
      }
    },
    [hasMapsApiKey, showToast]
  );

  const handleResetToKyotoCurated = useCallback(() => {
    placesActionsRef.current?.clearLivePlaces();
    setLivePlaces([]);
    setSearchParams((prev) => ({
      ...prev,
      destination: 'Kyoto, Japan',
      center: KYOTO_CENTER,
      isCurrentLocation: false,
    }));
  }, []);

  const destinationFilteredStays = useMemo(() => {
    if (livePlaces.length > 0) {
      return livePlaces;
    }
    if (searchParams.destination === 'Higashiyama & Gion, Kyoto') {
      return STAYS_DATA.filter(
        (s) => s.neighborhood.includes('Higashiyama') || s.neighborhood.includes('Gion')
      );
    }
    if (searchParams.destination === 'Arashiyama, Kyoto') {
      return STAYS_DATA.filter((s) => s.neighborhood.includes('Arashiyama'));
    }
    if (searchParams.destination === 'Central Nakagyo, Kyoto') {
      return STAYS_DATA.filter(
        (s) => s.neighborhood.includes('Nakagyo') || s.neighborhood.includes('Shimogyo')
      );
    }
    if (searchParams.isCurrentLocation && currentLocation) {
      return [...STAYS_DATA].sort(
        (a, b) => haversineKm(currentLocation, a.coords) - haversineKm(currentLocation, b.coords)
      );
    }
    return STAYS_DATA;
  }, [livePlaces, searchParams.destination, searchParams.isCurrentLocation, currentLocation]);

  const filteredAndSortedStays = useMemo(() => {
    if (livePlaces.length > 0) {
      const list = livePlaces.filter((stay) =>
        filters.minRating > 0 && stay.rating > 0 ? stay.rating >= filters.minRating : true
      );
      if (sortOption === 'rating_desc') {
        return [...list].sort((a, b) => b.rating - a.rating);
      }
      if (sortOption === 'reviews_desc') {
        return [...list].sort((a, b) => b.reviewCount - a.reviewCount);
      }
      return list;
    }

    const matched = filterStaysList(destinationFilteredStays, filters);
    const list = [...matched];
    switch (sortOption) {
      case 'price_asc':
        list.sort((a, b) => a.pricePerNight - b.pricePerNight);
        break;
      case 'price_desc':
        list.sort((a, b) => b.pricePerNight - a.pricePerNight);
        break;
      case 'rating_desc':
        list.sort((a, b) => b.rating - a.rating);
        break;
      case 'reviews_desc':
        list.sort((a, b) => b.reviewCount - a.reviewCount);
        break;
      default:
        break;
    }
    return list;
  }, [livePlaces, destinationFilteredStays, filters, sortOption]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.minPrice > 120 || filters.maxPrice < 600) count += 1;
    if (filters.minRating > 0) count += 1;
    if (filters.architectures.length > 0) count += filters.architectures.length;
    if (filters.amenities.length > 0) count += filters.amenities.length;
    if (filters.freeCancellationOnly) count += 1;
    if (filters.boutiqueSpaOnly) count += 1;
    if (filters.breakfastIncludedOnly) count += 1;
    if (filters.superhostOnly) count += 1;
    return count;
  }, [filters]);

  const openAuthView = useCallback((mode: AuthMode, notice?: string) => {
    setMapOpen(false);
    setDetailStay(null);
    setBookingStay(null);
    setAuthPromptNotice(notice ?? null);
    setAuthViewMode(mode);
    const targetPath = mode === 'login' ? '/login' : '/register';
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  }, []);

  const closeAuthView = useCallback(() => {
    setAuthViewMode(null);
    setAuthPromptNotice(null);
    if (window.location.pathname === '/login' || window.location.pathname === '/register') {
      window.history.pushState(null, '', '/');
    }
  }, []);

  const navigateToTab = useCallback((tab: ActiveTab) => {
    setAuthViewMode(null);
    setAuthPromptNotice(null);
    setActiveTab(tab);
    setMapOpen(false);
    const targetPath = tab === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  }, []);

  const toggleFavorite = async (stayId: string) => {
    const allKnown = [...livePlaces, ...STAYS_DATA];
    const stay = allKnown.find((s) => s.id === stayId);

    if (authToken) {
      try {
        const res = await authFetch(`/api/favorites/${encodeURIComponent(stayId)}/toggle`, {
          method: 'POST',
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.stayIds)) {
            setFavorites(data.stayIds);
          }
          showToast(
            data?.favorited
              ? `Saved ${stay?.name ?? 'stay'} to favorites`
              : `Removed ${stay?.name ?? 'stay'} from Saved`
          );
          return;
        }
      } catch {
        // Fall through to local update
      }
    }

    setFavorites((prev) => {
      const exists = prev.includes(stayId);
      if (exists) {
        showToast(`Removed ${stay?.name ?? 'stay'} from Saved`);
        return prev.filter((id) => id !== stayId);
      }
      showToast(`Saved ${stay?.name ?? 'stay'} to favorites`);
      return [...prev, stayId];
    });
  };

  const handleReserve = (stay: Stay, room?: RoomOption) => {
    setDetailStay(null);
    setBookingStay(stay);
    setBookingRoom(room ?? null);
  };

  const handleRequireAuthForBooking = (stay: Stay, room?: RoomOption) => {
    pendingBookingRef.current = { stay, room };
    openAuthView(
      'login',
      `Sign in or create an account to complete your reservation for ${stay.name}.`
    );
  };

  const handleViewOnMap = useCallback((stay: Stay) => {
    setDetailStay(null);
    setMapFocusStay(stay);
    setMapOpen(true);
  }, []);

  const handleShareStay = useCallback(
    async (stay: Stay) => {
      let shareUrl = '';
      if (stay.isLivePlaceResult && stay.googleMapsURI) {
        shareUrl = stay.googleMapsURI;
      } else {
        const url = new URL(window.location.href);
        url.pathname = '/';
        url.searchParams.set('stay', stay.id);
        shareUrl = url.toString();
      }

      let copied = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(shareUrl);
          copied = true;
        }
      } catch {
        copied = false;
      }

      if (!copied) {
        try {
          const textarea = document.createElement('textarea');
          textarea.value = shareUrl;
          textarea.setAttribute('readonly', '');
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          document.body.appendChild(textarea);
          textarea.select();
          copied = document.execCommand('copy');
          document.body.removeChild(textarea);
        } catch {
          copied = false;
        }
      }

      if (copied) {
        showToast(`Copied link for ${stay.name}`);
      } else {
        showToast('Unable to copy link in this browser');
      }
    },
    [showToast]
  );

  const handleCreateBooking = async (input: CreateBookingInput): Promise<Booking> => {
    const res = await authFetch('/api/bookings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    });

    if (!res.ok) {
      let errMsg = 'Unable to confirm booking right now.';
      try {
        const errData = await res.json();
        if (typeof errData?.message === 'string') errMsg = errData.message;
      } catch {
        // Ignore parse error
      }
      throw new Error(errMsg);
    }

    const data = await res.json();
    const created: Booking = {
      ...(data.booking as Booking),
      emailConfirmation: data.emailConfirmation ?? data.booking?.emailConfirmation,
    };

    const recipientEmail = created.emailConfirmation?.to ?? authUser?.email;

    setBookings((prev) => [created, ...prev]);
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: `Confirmed: ${created.stayName}`,
        body: recipientEmail
          ? `Code ${created.confirmationCode} (${formatDisplayDate(created.checkIn)}–${formatDisplayDate(created.checkOut)}). Confirmation email sent to ${recipientEmail}.`
          : `Code ${created.confirmationCode} for ${formatDisplayDate(created.checkIn)}–${formatDisplayDate(created.checkOut)}.`,
        time: 'Just now',
        unread: true,
        stayId: created.stayId,
      },
      ...prev,
    ]);

    if (recipientEmail) {
      showToast(`Confirmation email sent to ${recipientEmail}`);
    }

    return created;
  };

  const handleCancelBooking = async (bookingId: string) => {
    try {
      const res = await authFetch(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
        method: 'PATCH',
      });
      if (!res.ok) {
        showToast('Unable to cancel reservation right now');
        return;
      }
      const data = await res.json();
      const updated = data.booking as Booking;
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? updated : b)));
      showToast('Reservation cancelled');
    } catch {
      showToast('Unable to cancel reservation right now');
    }
  };

  const handleCheckoutAndRequestFeedback = async (
    bookingId: string,
    opts: { channel: FeedbackChannelPreference; phone?: string }
  ): Promise<{ booking: Booking; feedbackDispatches: SimulatedFeedbackDispatch[] }> => {
    const res = await authFetch(`/api/bookings/${encodeURIComponent(bookingId)}/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        typeof data?.message === 'string'
          ? data.message
          : 'Unable to complete checkout and send feedback invite.'
      );
    }
    const updatedBooking = data.booking as Booking;
    const feedbackDispatches = (data.feedbackDispatches ?? []) as SimulatedFeedbackDispatch[];

    setBookings((prev) => prev.map((b) => (b.id === bookingId ? updatedBooking : b)));
    const channelsSummary = feedbackDispatches.map((d) => d.channel.toUpperCase()).join(' / ');
    setNotifications((prev) => [
      {
        id: `notif-fb-${Date.now()}`,
        title: `Checked out: ${updatedBooking.stayName}`,
        body: `Feedback & rating invite sent via ${channelsSummary || 'Email'}.`,
        time: 'Just now',
        unread: true,
        stayId: updatedBooking.stayId,
      },
      ...prev,
    ]);
    showToast(`Checked out! Feedback invite sent via ${channelsSummary || 'Email'}`);
    return { booking: updatedBooking, feedbackDispatches };
  };

  const handleSendFeedbackInvite = async (
    bookingId: string,
    opts: { channel: FeedbackChannelPreference; phone?: string }
  ): Promise<{ booking: Booking; feedbackDispatches: SimulatedFeedbackDispatch[] }> => {
    const res = await authFetch(`/api/bookings/${encodeURIComponent(bookingId)}/feedback-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        typeof data?.message === 'string' ? data.message : 'Unable to send feedback invite.'
      );
    }
    const updatedBooking = data.booking as Booking;
    const feedbackDispatches = (data.feedbackDispatches ?? []) as SimulatedFeedbackDispatch[];
    setBookings((prev) => prev.map((b) => (b.id === bookingId ? updatedBooking : b)));
    const channelsSummary = feedbackDispatches.map((d) => d.channel.toUpperCase()).join(' / ');
    showToast(`Feedback link sent via ${channelsSummary || 'Email'}`);
    return { booking: updatedBooking, feedbackDispatches };
  };

  const handleSubmitFeedback = async (
    bookingId: string,
    opts: { rating: number; comment: string; channel: string }
  ) => {
    const res = await authFetch(`/api/bookings/${encodeURIComponent(bookingId)}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        typeof data?.message === 'string' ? data.message : 'Unable to save your rating.'
      );
    }
    const updatedBooking = data.booking as Booking;
    setBookings((prev) => prev.map((b) => (b.id === bookingId ? updatedBooking : b)));
    showToast('Thank you! Your rating and feedback have been saved.');
  };

  const handleLogout = useCallback(async () => {
    await logout();
    setBookings([]);
    pendingBookingRef.current = null;
    navigateToTab('explore');
    showToast('Signed out safely');
  }, [logout, navigateToTab, showToast]);

  const savedStays = useMemo(
    () => STAYS_DATA.filter((s) => favorites.includes(s.id)),
    [favorites]
  );

  const activeBookingsCount = useMemo(
    () => bookings.filter((b) => b.status === 'Confirmed').length,
    [bookings]
  );

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {hasMapsApiKey && (
        <LivePlacesBridge
          onReady={handlePlacesBridgeReady}
          onStateChange={handlePlacesStateChange}
        />
      )}

      <Header
        activeTab={activeTab}
        onSelectTab={(tab) => navigateToTab(tab)}
        notifications={notifications}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))
        }
        onSelectNotificationStay={(stayId) => {
          if (stayId) {
            const target = STAYS_DATA.find((s) => s.id === stayId);
            if (target) setDetailStay(target);
          }
        }}
        savedCount={favorites.length}
        bookingsCount={activeBookingsCount}
        authUser={authUser}
        onOpenAuth={(mode) => openAuthView(mode)}
        onLogout={() => void handleLogout()}
      />

      <main className="flex-1 flex flex-col relative w-full pt-16 pb-24 md:pb-16">
        {authViewMode ? (
          <AuthView
            mode={authViewMode}
            onChangeMode={(next) => openAuthView(next, authPromptNotice ?? undefined)}
            promptNotice={authPromptNotice}
            onCancel={() => {
              pendingBookingRef.current = null;
              closeAuthView();
            }}
            onSuccess={(msg) => {
              showToast(msg);
              const pending = pendingBookingRef.current;
              pendingBookingRef.current = null;
              closeAuthView();
              if (pending) {
                setBookingStay(pending.stay);
                setBookingRoom(pending.room ?? null);
              }
            }}
          />
        ) : (
          <>
            {activeTab === 'explore' && (
          <div className="flex flex-col w-full relative">
            {/* Top Search Context Bar */}
            <section className="sticky top-16 z-30 bg-surface/95 backdrop-blur-md shadow-sm">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5">
                <div className="flex items-center gap-2 bg-surface-container-lowest rounded-xl p-2 shadow-[0_4px_16px_rgba(27,27,30,0.04)]">
                  <button
                    type="button"
                    aria-label="Edit Search Destination"
                    onClick={() => setSearchEditOpen(true)}
                    className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-primary transition-transform active:scale-95 shrink-0 cursor-pointer"
                  >
                    <Icon name="search" className="text-[20px]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSearchEditOpen(true)}
                    className="flex flex-col min-w-0 flex-1 text-left cursor-pointer py-0.5"
                  >
                    <span className="text-sm font-semibold text-on-surface truncate">
                      {searchParams.destination}
                    </span>
                    <span className="text-xs text-on-surface-variant truncate tabular-nums">
                      {formatDisplayDate(searchParams.checkIn)}–{formatDisplayDate(searchParams.checkOut)} •{' '}
                      {searchParams.guests}{' '}
                      {searchParams.guests === 1 ? 'Guest' : 'Guests'}, {searchParams.rooms}{' '}
                      {searchParams.rooms === 1 ? 'Room' : 'Rooms'}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-label="Search near my current location"
                    disabled={isLocating}
                    onClick={() => void handleUseCurrentLocation()}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-60 ${
                      searchParams.isCurrentLocation
                        ? 'bg-primary-fixed text-on-primary-fixed'
                        : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                    }`}
                  >
                    <Icon name="my_location" className="text-[16px] text-primary" />
                    <span className="text-xs font-semibold whitespace-nowrap hidden sm:inline">
                      {isLocating ? 'Locating…' : 'Near me'}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-label="Toggle map view"
                    onClick={() => setMapOpen((prev) => !prev)}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full transition-colors shrink-0 cursor-pointer ${
                      mapOpen
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container-high text-on-surface hover:bg-surface-container-highest'
                    }`}
                  >
                    <Icon
                      name={mapOpen ? 'format_list_bulleted' : 'map'}
                      className={`text-[16px] ${mapOpen ? 'text-on-primary' : 'text-primary'}`}
                    />
                    <span className="text-xs font-semibold whitespace-nowrap">
                      {mapOpen ? 'List' : 'Map'}
                    </span>
                  </button>
                </div>

                {/* Scrollable Filter Chips */}
                <div className="flex items-center gap-2 overflow-x-auto pt-2.5 pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setFilterModalOpen(true)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-primary-container text-on-primary-container text-xs font-semibold shrink-0 shadow-sm active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
                  >
                    <Icon name="tune" className="text-[16px]" />
                    <span className="tabular-nums">Filters ({activeFilterCount})</span>
                  </button>

                  {livePlaces.length > 0 && (
                    <button
                      type="button"
                      onClick={handleResetToKyotoCurated}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-inverse-surface text-inverse-on-surface text-xs font-semibold shrink-0 shadow-sm cursor-pointer whitespace-nowrap"
                    >
                      <span>Kyoto Curated</span>
                      <Icon name="close" className="text-[14px]" />
                    </button>
                  )}

                  {/* Under $350 chip */}
                  <button
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        maxPrice: prev.maxPrice <= 350 ? 600 : 350,
                      }))
                    }
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold shrink-0 active:scale-95 transition-all cursor-pointer whitespace-nowrap ${
                      filters.maxPrice <= 350
                        ? 'bg-surface-container-highest text-on-surface'
                        : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface shadow-sm'
                    }`}
                  >
                    <span>Under $350</span>
                    {filters.maxPrice <= 350 && (
                      <Icon name="close" className="text-[14px] text-on-surface-variant" />
                    )}
                  </button>

                  {/* 4.5+ chip */}
                  <button
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        minRating: prev.minRating >= 4.5 ? 0 : 4.5,
                      }))
                    }
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold shrink-0 active:scale-95 transition-all cursor-pointer whitespace-nowrap ${
                      filters.minRating >= 4.5
                        ? 'bg-surface-container-highest text-on-surface'
                        : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface shadow-sm'
                    }`}
                  >
                    <Icon name="star" filled className="text-[14px] text-primary" />
                    <span>4.5+</span>
                    {filters.minRating >= 4.5 && (
                      <Icon name="close" className="text-[14px] text-on-surface-variant" />
                    )}
                  </button>

                  {/* Free cancellation chip */}
                  <button
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        freeCancellationOnly: !prev.freeCancellationOnly,
                      }))
                    }
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                      filters.freeCancellationOnly
                        ? 'bg-surface-container-highest text-on-surface'
                        : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface shadow-sm'
                    }`}
                  >
                    <span>Free cancellation</span>
                    {filters.freeCancellationOnly && (
                      <Icon name="close" className="text-[14px] text-on-surface-variant" />
                    )}
                  </button>

                  {/* Boutique & Spa chip */}
                  <button
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        boutiqueSpaOnly: !prev.boutiqueSpaOnly,
                      }))
                    }
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                      filters.boutiqueSpaOnly
                        ? 'bg-surface-container-highest text-on-surface'
                        : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface shadow-sm'
                    }`}
                  >
                    <span>Boutique &amp; Spa</span>
                    {filters.boutiqueSpaOnly && (
                      <Icon name="close" className="text-[14px] text-on-surface-variant" />
                    )}
                  </button>

                  {/* Breakfast included chip */}
                  <button
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        breakfastIncludedOnly: !prev.breakfastIncludedOnly,
                      }))
                    }
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                      filters.breakfastIncludedOnly
                        ? 'bg-surface-container-highest text-on-surface'
                        : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface shadow-sm'
                    }`}
                  >
                    <span>Breakfast included</span>
                    {filters.breakfastIncludedOnly && (
                      <Icon name="close" className="text-[14px] text-on-surface-variant" />
                    )}
                  </button>

                  {/* Superhost chip */}
                  <button
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        superhostOnly: !prev.superhostOnly,
                      }))
                    }
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                      filters.superhostOnly
                        ? 'bg-surface-container-highest text-on-surface'
                        : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface shadow-sm'
                    }`}
                  >
                    <Icon name="verified" className="text-[14px] text-secondary" />
                    <span>Superhost</span>
                    {filters.superhostOnly && (
                      <Icon name="close" className="text-[14px] text-on-surface-variant" />
                    )}
                  </button>
                </div>
              </div>
            </section>

            {/* Results Metadata & Controls */}
            <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-4 pb-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[18px] leading-6 font-semibold text-on-surface tabular-nums">
                    {isSearchingPlaces
                      ? 'Searching nearby stays…'
                      : livePlaces.length > 0
                        ? `${filteredAndSortedStays.length} stays via Google Maps`
                        : `${filteredAndSortedStays.length} curated ${
                            filteredAndSortedStays.length === 1 ? 'stay' : 'stays'
                          }`}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    {livePlaces.length > 0
                      ? `Nearby lodging around ${searchParams.destination}`
                      : 'Traditional machiya to modern sanctuary retreats'}
                  </p>
                </div>

                {/* Sort Dropdown */}
                <div className="relative" ref={sortDropdownRef}>
                  <button
                    type="button"
                    aria-expanded={sortMenuOpen}
                    onClick={() => setSortMenuOpen((prev) => !prev)}
                    className="flex items-center gap-1 text-on-surface text-xs font-semibold bg-surface-container-lowest px-3.5 py-2 rounded-lg shadow-sm hover:bg-surface-container-low transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{SORT_LABELS[sortOption]}</span>
                    <Icon name="expand_more" className="text-[16px]" />
                  </button>

                  {sortMenuOpen && (
                    <div className="absolute right-0 mt-1.5 w-48 bg-surface-container-lowest rounded-xl shadow-[0_12px_32px_rgba(27,27,30,0.12)] border border-outline-variant/40 py-1.5 z-30">
                      {(Object.keys(SORT_LABELS) as SortOption[]).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setSortOption(opt);
                            setSortMenuOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between cursor-pointer ${
                            sortOption === opt
                              ? 'text-primary font-semibold bg-primary-fixed/25'
                              : 'text-on-surface hover:bg-surface-container-low'
                          }`}
                        >
                          <span>{SORT_LABELS[opt]}</span>
                          {sortOption === opt && <Icon name="check" className="text-[15px]" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Display Total Price With Taxes Toggle */}
              {livePlaces.length === 0 && (
                <div className="flex items-center justify-between bg-surface-container-low px-4 py-2.5 rounded-xl">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon name="receipt_long" className="text-[18px] text-tertiary shrink-0" />
                    <span className="text-xs text-on-surface font-medium truncate">
                      Display total price with taxes &amp; fees
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                    <input
                      id="taxToggle"
                      type="checkbox"
                      checked={includeTaxes}
                      onChange={(e) => setIncludeTaxes(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-surface-container-highest rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
                  </label>
                </div>
              )}

              {placesSearchError && (
                <div className="bg-error-container/50 text-on-error-container px-4 py-2.5 rounded-xl text-xs font-medium">
                  {placesSearchError}
                </div>
              )}
            </div>

            {/* Property Cards Grid */}
            <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-1 pb-12">
              {filteredAndSortedStays.length === 0 ? (
                <div className="bg-surface-container-lowest rounded-2xl p-8 sm:p-12 text-center shadow-[0_8px_24px_-4px_rgba(27,27,30,0.05)] max-w-lg mx-auto my-6">
                  <div className="w-12 h-12 rounded-full bg-surface-container text-primary flex items-center justify-center mx-auto mb-3">
                    <Icon name="search_off" className="text-[24px]" />
                  </div>
                  <h2 className="font-display text-xl font-semibold text-on-surface">
                    No matching stays found
                  </h2>
                  <p className="text-sm text-on-surface-variant mt-1.5">
                    Try expanding your nightly budget or returning to the curated Kyoto collection.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFilters({ ...DEFAULT_FILTERS, minRating: 0 });
                      handleResetToKyotoCurated();
                    }}
                    className="mt-5 bg-primary hover:bg-primary-container text-on-primary px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm cursor-pointer transition-colors"
                  >
                    Reset all filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredAndSortedStays.map((stay) => (
                    <StayCard
                      key={stay.id}
                      stay={stay}
                      nights={searchParams.nights}
                      includeTaxes={includeTaxes}
                      isFavorite={favorites.includes(stay.id)}
                      onToggleFavorite={toggleFavorite}
                      onOpenDetail={(s) => setDetailStay(s)}
                      onReserve={(s) => handleReserve(s)}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Floating Action Pill (Quick Filters / Map View CTA) */}
            {!mapOpen && (
              <aside className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center bg-inverse-surface text-inverse-on-surface rounded-full shadow-[0_12px_32px_rgba(27,27,30,0.25)] p-1.5 gap-1 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setFilterModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-full hover:bg-white/10 active:scale-95 transition-all text-inverse-on-surface text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Icon name="tune" className="text-[16px]" />
                  <span className="tabular-nums">Filters • {activeFilterCount}</span>
                </button>
                <div className="w-px h-4 bg-white/20" />
                <button
                  type="button"
                  onClick={() => {
                    setMapFocusStay(null);
                    setMapOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-full hover:bg-white/10 active:scale-95 transition-all text-inverse-on-surface text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Icon name="map" className="text-[16px]" />
                  <span>Map View</span>
                </button>
              </aside>
            )}
          </div>
        )}

        {activeTab === 'saved' && (
          <SavedView
            savedStays={savedStays}
            nights={searchParams.nights}
            includeTaxes={includeTaxes}
            onToggleFavorite={(id) => void toggleFavorite(id)}
            onOpenDetail={(s) => setDetailStay(s)}
            onReserve={(s) => handleReserve(s)}
            onGoExplore={() => setActiveTab('explore')}
          />
        )}

        {activeTab === 'bookings' && (
          <BookingsView
            bookings={bookings}
            authUser={authUser}
            onCancelBooking={(id) => void handleCancelBooking(id)}
            onCheckoutAndRequestFeedback={handleCheckoutAndRequestFeedback}
            onSendFeedbackInvite={handleSendFeedbackInvite}
            onSubmitFeedback={handleSubmitFeedback}
            initialFeedbackBookingId={initialFeedbackBookingId}
            onClearInitialFeedback={() => setInitialFeedbackBookingId(null)}
            onGoExplore={() => setActiveTab('explore')}
            onOpenStayById={(stayId) => {
              const found = STAYS_DATA.find((s) => s.id === stayId);
              if (found) setDetailStay(found);
            }}
            onOpenAuth={(mode) => openAuthView(mode)}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            includeTaxes={includeTaxes}
            onToggleIncludeTaxes={setIncludeTaxes}
            savedCount={favorites.length}
            bookingsCount={activeBookingsCount}
            authUser={authUser}
            onOpenAuth={(mode) => openAuthView(mode)}
            onShowToast={showToast}
            onLogout={() => void handleLogout()}
            onOpenAdmin={() => navigateToTab('admin')}
          />
        )}

        {activeTab === 'admin' && (
          <AdminDashboardView
            authUser={authUser}
            authFetch={authFetch}
            onOpenAuth={(mode) => openAuthView(mode)}
            onShowToast={showToast}
            onGoExplore={() => navigateToTab('explore')}
          />
        )}
          </>
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => navigateToTab(tab)}
        savedCount={favorites.length}
        bookingsCount={activeBookingsCount}
        authUser={authUser}
      />

      {/* Interactive Modals & Overlays */}
      <FilterModal
        isOpen={filterModalOpen}
        onClose={() => setFilterModalOpen(false)}
        filters={filters}
        onApply={(next) => setFilters(next)}
        allStays={destinationFilteredStays}
        destination={searchParams.destination}
      />

      <MapOverlay
        isOpen={mapOpen}
        onClose={() => {
          setMapOpen(false);
          setMapFocusStay(null);
        }}
        stays={filteredAndSortedStays}
        includeTaxes={includeTaxes}
        onOpenDetail={(s) => setDetailStay(s)}
        onReserve={(s) => handleReserve(s)}
        destination={searchParams.destination}
        center={mapFocusStay ? mapFocusStay.coords : searchParams.center}
        focusedStay={mapFocusStay}
        currentLocation={currentLocation}
        hasMapsApiKey={hasMapsApiKey}
        isLocating={isLocating}
        isSearchingPlaces={isSearchingPlaces}
        placesSearchError={placesSearchError}
        onUseCurrentLocation={() => void handleUseCurrentLocation()}
        onSearchArea={(c, r) => void handleSearchArea(c, r)}
        onSelectSearchedPlace={(label, c) => void handleSelectSearchedPlace(label, c)}
      />

      <SearchEditModal
        isOpen={searchEditOpen}
        onClose={() => setSearchEditOpen(false)}
        searchParams={searchParams}
        hasMapsApiKey={hasMapsApiKey}
        isLocating={isLocating}
        locationError={locationError}
        onRequestCurrentLocation={requestCurrentLocation}
        onApply={(next, triggerLiveSearch) => {
          setSearchParams(next);
          if (triggerLiveSearch && hasMapsApiKey && placesActionsRef.current) {
            void placesActionsRef.current.searchNearbyLodging(next.center, 5000);
          } else if (!triggerLiveSearch) {
            placesActionsRef.current?.clearLivePlaces();
            setLivePlaces([]);
          }
        }}
      />

      <StayDetailModal
        stay={detailStay}
        onClose={() => setDetailStay(null)}
        nights={searchParams.nights}
        includeTaxes={includeTaxes}
        isFavorite={detailStay ? favorites.includes(detailStay.id) : false}
        onToggleFavorite={(id) => void toggleFavorite(id)}
        onReserveRoom={(stay, room) => handleReserve(stay, room)}
        onViewOnMap={handleViewOnMap}
        onShare={(s) => void handleShareStay(s)}
        bookings={bookings}
        checkIn={searchParams.checkIn}
        checkOut={searchParams.checkOut}
      />

      <BookingModal
        stay={bookingStay}
        initialRoom={bookingRoom}
        searchParams={searchParams}
        authUser={authUser}
        onClose={() => setBookingStay(null)}
        onRequireAuth={handleRequireAuthForBooking}
        onCreateBooking={handleCreateBooking}
        onViewBookings={() => setActiveTab('bookings')}
      />

      {/* Subtle Toast Banner */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] bg-inverse-surface text-inverse-on-surface px-4 py-2 rounded-full text-xs font-semibold shadow-lg pointer-events-none"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export function App() {
  const [mapsAuthFailed, setMapsAuthFailed] = useState(false);

  useEffect(() => {
    const onAuthFailure = () => setMapsAuthFailed(true);
    window.addEventListener('gmp-auth-failure', onAuthFailure);
    return () => window.removeEventListener('gmp-auth-failure', onAuthFailure);
  }, []);

  const hasMapsApiKey = HAS_VALID_MAPS_KEY_FORMAT && !mapsAuthFailed;

  return (
    <AuthProvider>
      {hasMapsApiKey ? (
        <APIProvider
          apiKey={RAW_MAPS_API_KEY}
          libraries={['places', 'marker', 'geometry']}
          language="en"
          region="JP"
        >
          <AuraStaysShell hasMapsApiKey={true} />
        </APIProvider>
      ) : (
        <AuraStaysShell hasMapsApiKey={false} />
      )}
    </AuthProvider>
  );
}

export default App;
