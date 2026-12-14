import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  phone: text('phone'),
  passwordHash: text('password_hash'),
  authProvider: text('auth_provider').notNull().default('local'),
  role: text('role').notNull().default('guest'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const stays = pgTable('stays', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  destination: text('destination').notNull(),
  neighborhood: text('neighborhood').notNull(),
  landmarkDistance: text('landmark_distance').notNull(),
  locationIcon: text('location_icon').notNull().default('location_on'),
  architecture: text('architecture').notNull(),
  rating: real('rating').notNull().default(0),
  reviewCount: integer('review_count').notNull().default(0),
  pricePerNight: integer('price_per_night').notNull(),
  originalPricePerNight: integer('original_price_per_night'),
  discountPercent: integer('discount_percent'),
  taxRate: real('tax_rate').notNull().default(0.12),
  badge: jsonb('badge'),
  freeCancellation: boolean('free_cancellation').notNull().default(true),
  freeCancellationNote: text('free_cancellation_note'),
  scarcityNote: text('scarcity_note'),
  superhost: boolean('superhost').notNull().default(false),
  boutiqueSpa: boolean('boutique_spa').notNull().default(false),
  breakfastIncluded: boolean('breakfast_included').notNull().default(false),
  amenities: text('amenities').array().notNull().default([]),
  highlights: jsonb('highlights').notNull().default([]),
  images: text('images').array().notNull().default([]),
  fallbackImage: text('fallback_image').notNull(),
  photoTotalLabel: integer('photo_total_label').notNull().default(0),
  description: text('description').notNull(),
  architectNote: text('architect_note').notNull().default(''),
  coordsLat: real('coords_lat').notNull(),
  coordsLng: real('coords_lng').notNull(),
  mapPositionTop: real('map_position_top').notNull().default(50),
  mapPositionLeft: real('map_position_left').notNull().default(50),
  placeId: text('place_id'),
  googleMapsUri: text('google_maps_uri'),
  photoAttribution: jsonb('photo_attribution'),
  isLivePlaceResult: boolean('is_live_place_result').notNull().default(false),
  rooms: jsonb('rooms').notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const bookings = pgTable('bookings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  confirmationCode: text('confirmation_code').notNull().unique(),
  stayId: text('stay_id').notNull(),
  stayName: text('stay_name').notNull(),
  stayImage: text('stay_image').notNull(),
  neighborhood: text('neighborhood').notNull(),
  roomName: text('room_name').notNull(),
  checkIn: text('check_in').notNull(),
  checkOut: text('check_out').notNull(),
  checkInTime: text('check_in_time'),
  nights: integer('nights').notNull(),
  guests: integer('guests').notNull(),
  totalPaid: integer('total_paid').notNull(),
  paymentStatus: text('payment_status').notNull().default('Paid (Demo)'),
  paymentLast4: text('payment_last4').notNull().default('4242'),
  paymentMethod: text('payment_method').notNull().default('Card'),
  status: text('status').notNull().default('Confirmed'),
  freeCancellation: boolean('free_cancellation').notNull().default(true),
  guestPhone: text('guest_phone'),
  feedbackChannel: text('feedback_channel').notNull().default('email'),
  specialRequest: text('special_request'),
  bookedAt: timestamp('booked_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  bookingId: text('booking_id'),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  bookingId: integer('booking_id')
    .references(() => bookings.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  stayId: text('stay_id').notNull(),
  guestName: text('guest_name').notNull(),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull(),
  channel: text('channel').notNull().default('email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const favorites = pgTable(
  'favorites',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    stayId: text('stay_id').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('favorites_user_stay_idx').on(table.userId, table.stayId)]
);

export const usersRelations = relations(users, ({ many }) => ({
  bookings: many(bookings),
  favorites: many(favorites),
  reviews: many(reviews),
}));

export const bookingsRelations = relations(bookings, ({ one }) => ({
  user: one(users, {
    fields: [bookings.userId],
    references: [users.id],
  }),
  review: one(reviews, {
    fields: [bookings.id],
    references: [reviews.bookingId],
  }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  user: one(users, {
    fields: [reviews.userId],
    references: [users.id],
  }),
  booking: one(bookings, {
    fields: [reviews.bookingId],
    references: [bookings.id],
  }),
}));

export const favoritesRelations = relations(favorites, ({ one }) => ({
  user: one(users, {
    fields: [favorites.userId],
    references: [users.id],
  }),
}));

// ── Agent / Telegram tables ──────────────────────────────────────────────────

export const telegramSessions = pgTable('telegram_sessions', {
  id: serial('id').primaryKey(),
  telegramUserId: text('telegram_user_id').notNull().unique(),
  telegramUsername: text('telegram_username'),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  linkedAt: timestamp('linked_at').defaultNow().notNull(),
});

export const agentConversations = pgTable('agent_conversations', {
  id: serial('id').primaryKey(),
  telegramUserId: text('telegram_user_id').notNull().unique(),
  messages: jsonb('messages').notNull().default([]),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const agentAuditLog = pgTable('agent_audit_log', {
  id: serial('id').primaryKey(),
  telegramUserId: text('telegram_user_id').notNull(),
  userId: integer('user_id'),
  toolCalled: text('tool_called').notNull(),
  input: jsonb('input'),
  output: jsonb('output'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
