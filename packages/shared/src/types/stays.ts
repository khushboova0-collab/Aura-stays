export type PropertyArchitecture =
  | 'Boutique Hotel'
  | 'Luxury Ryokan'
  | 'Heritage Machiya'
  | 'Design Studio';

export type AmenityKey =
  | 'Natural Onsen Bath'
  | 'Traditional Breakfast'
  | 'Private Zen Garden'
  | 'Tea Ceremony Room'
  | 'Workspace / High Wi-Fi';

export type SortOption =
  | 'recommended'
  | 'price_asc'
  | 'price_desc'
  | 'rating_desc'
  | 'reviews_desc';

export type ActiveTab = 'explore' | 'saved' | 'bookings' | 'profile' | 'admin';

export interface StayHighlight {
  icon: string;
  label: string;
}

export interface RoomOption {
  id: string;
  name: string;
  description: string;
  sizeSqm: number;
  bedConfig: string;
  priceDelta: number;
}

export interface Stay {
  id: string;
  name: string;
  destination: string;
  neighborhood: string;
  landmarkDistance: string;
  locationIcon: string;
  architecture: PropertyArchitecture;
  rating: number;
  reviewCount: number;
  pricePerNight: number;
  originalPricePerNight?: number;
  discountPercent?: number;
  taxRate: number;
  badge?: {
    label: string;
    icon: string;
    tone: 'primary' | 'neutral';
  };
  freeCancellation: boolean;
  freeCancellationNote?: string;
  scarcityNote?: string;
  superhost: boolean;
  boutiqueSpa: boolean;
  breakfastIncluded: boolean;
  amenities: AmenityKey[];
  highlights: StayHighlight[];
  images: string[];
  fallbackImage: string;
  photoTotalLabel: number;
  description: string;
  architectNote: string;
  coords: {
    lat: number;
    lng: number;
  };
  mapPosition: {
    topPercent: number;
    leftPercent: number;
  };
  placeId?: string;
  googleMapsURI?: string;
  photoAttribution?: {
    displayName: string;
    uri?: string;
  };
  isLivePlaceResult?: boolean;
  bookedDates?: string[];
  rooms: RoomOption[];
}

export interface FilterState {
  minPrice: number;
  maxPrice: number;
  architectures: PropertyArchitecture[];
  minRating: number;
  amenities: AmenityKey[];
  freeCancellationOnly: boolean;
  boutiqueSpaOnly: boolean;
  breakfastIncludedOnly: boolean;
  superhostOnly: boolean;
}

export interface SearchParams {
  destination: string;
  center: {
    lat: number;
    lng: number;
  };
  isCurrentLocation?: boolean;
  checkIn: string;
  checkOut: string;
  checkInTime: string;
  nights: number;
  guests: number;
  rooms: number;
}

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone?: string | null;
  authProvider: string;
  role: string;
}

export type FeedbackChannel = 'email' | 'sms' | 'whatsapp';
export type FeedbackChannelPreference = FeedbackChannel | 'all';

export interface SimulatedFeedbackDispatch {
  messageId: string;
  channel: FeedbackChannel;
  recipient: string;
  recipientName: string;
  bookingId: string;
  confirmationCode: string;
  stayName: string;
  subject?: string;
  messageBody: string;
  feedbackUrl: string;
  actionUrl: string;
  status: 'Simulated (Sent)';
  sentAt: string;
}

export interface GuestReview {
  id: string;
  bookingId: string;
  stayId: string;
  guestName: string;
  rating: number;
  comment: string;
  channel: string;
  createdAt: string;
}

export interface SimulatedEmailConfirmation {
  messageId: string;
  from: string;
  to: string;
  recipientName: string;
  subject: string;
  status: 'Simulated (Sent)';
  sentAt: string;
  textBody: string;
}

export interface Booking {
  id: string;
  confirmationCode: string;
  stayId: string;
  stayName: string;
  stayImage: string;
  neighborhood: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  checkInTime?: string | null;
  nights: number;
  guests: number;
  totalPaid: number;
  paymentStatus?: string;
  paymentLast4?: string;
  paymentMethod?: string;
  status: 'Confirmed' | 'Completed' | 'Cancelled';
  freeCancellation: boolean;
  guestPhone?: string;
  feedbackChannel?: FeedbackChannelPreference;
  bookedAt: string;
  specialRequest?: string;
  emailConfirmation?: SimulatedEmailConfirmation;
  review?: GuestReview;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
  stayId?: string;
}
