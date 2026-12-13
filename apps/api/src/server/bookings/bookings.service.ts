import {
  BadRequestException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { bookings, reviews, users } from '../../db/schema.ts';
import { NotificationsService } from '../notifications/notifications.service.ts';
import { serializeReview } from '../reviews/reviews.service.ts';
import {
  sendSimulatedBookingConfirmationEmail,
  type SimulatedEmailConfirmation,
} from './email-confirmation.ts';
import { normalizePhoneNumber, type FeedbackChannelPreference } from './feedback-invite.ts';

export interface BookingUserIdentity {
  id: number;
  email: string;
  name: string;
  phone?: string | null;
}

export interface CreateBookingPayload {
  stayId?: string;
  stayName?: string;
  stayImage?: string;
  neighborhood?: string;
  roomName?: string;
  checkIn?: string;
  checkOut?: string;
  checkInTime?: string;
  nights?: number;
  guests?: number;
  totalPaid?: number;
  freeCancellation?: boolean;
  specialRequest?: string;
  paymentMethod?: 'Card' | 'Wallet';
  cardLast4?: string;
  guestPhone?: string;
  feedbackChannel?: FeedbackChannelPreference;
}

function parseChannelPreference(
  raw?: string,
  fallback: FeedbackChannelPreference = 'email'
): FeedbackChannelPreference {
  if (raw === 'email' || raw === 'sms' || raw === 'whatsapp' || raw === 'all') {
    return raw;
  }
  return fallback;
}

function serializeBooking(
  row: typeof bookings.$inferSelect,
  reviewRow?: typeof reviews.$inferSelect | null
) {
  return {
    id: String(row.id),
    confirmationCode: row.confirmationCode,
    stayId: row.stayId,
    stayName: row.stayName,
    stayImage: row.stayImage,
    neighborhood: row.neighborhood,
    roomName: row.roomName,
    checkIn: row.checkIn,
    checkOut: row.checkOut,
    checkInTime: row.checkInTime ?? undefined,
    nights: row.nights,
    guests: row.guests,
    totalPaid: row.totalPaid,
    paymentStatus: row.paymentStatus,
    paymentLast4: row.paymentLast4,
    paymentMethod: row.paymentMethod,
    status: row.status as 'Confirmed' | 'Completed' | 'Cancelled',
    freeCancellation: row.freeCancellation,
    guestPhone: row.guestPhone ?? undefined,
    feedbackChannel: row.feedbackChannel as FeedbackChannelPreference,
    bookedAt: row.bookedAt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    specialRequest: row.specialRequest ?? undefined,
    review: reviewRow ? serializeReview(reviewRow) : undefined,
  };
}

@Injectable()
export class BookingsService {
  constructor(
    @Inject(NotificationsService) private readonly notificationsService: NotificationsService
  ) {}

  async listForUser(userId: number) {
    try {
      const rows = await db
        .select({
          booking: bookings,
          review: reviews,
        })
        .from(bookings)
        .leftJoin(reviews, eq(bookings.id, reviews.bookingId))
        .where(eq(bookings.userId, userId))
        .orderBy(desc(bookings.bookedAt));
      return rows.map((r) => serializeBooking(r.booking, r.review));
    } catch (error) {
      console.error('Database error fetching bookings:', error);
      throw new InternalServerErrorException('Unable to load your bookings right now.');
    }
  }

  async createForUser(
    user: BookingUserIdentity,
    payload: CreateBookingPayload
  ): Promise<ReturnType<typeof serializeBooking> & { emailConfirmation: SimulatedEmailConfirmation }> {
    const stayId = typeof payload.stayId === 'string' ? payload.stayId.trim() : '';
    const stayName = typeof payload.stayName === 'string' ? payload.stayName.trim() : '';
    const stayImage = typeof payload.stayImage === 'string' ? payload.stayImage.trim() : '';
    const neighborhood =
      typeof payload.neighborhood === 'string' ? payload.neighborhood.trim() : '';
    const roomName = typeof payload.roomName === 'string' ? payload.roomName.trim() : '';
    const checkIn = typeof payload.checkIn === 'string' ? payload.checkIn.trim() : '';
    const checkOut = typeof payload.checkOut === 'string' ? payload.checkOut.trim() : '';
    const checkInTime =
      typeof payload.checkInTime === 'string' && payload.checkInTime.trim().length > 0
        ? payload.checkInTime.trim().slice(0, 20)
        : null;
    const nights = Number(payload.nights);
    const guests = Number(payload.guests);
    const totalPaid = Math.round(Number(payload.totalPaid));
    const paymentMethod = payload.paymentMethod === 'Wallet' ? 'Wallet' : 'Card';
    const rawLast4 = typeof payload.cardLast4 === 'string' ? payload.cardLast4.replace(/\D/g, '') : '';
    const paymentLast4 =
      paymentMethod === 'Wallet'
        ? 'PAY'
        : rawLast4.length === 4
          ? rawLast4
          : '4242';

    if (!stayId || !stayName || !roomName || !checkIn || !checkOut) {
      throw new BadRequestException('Incomplete booking stay details.');
    }
    const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!isoDatePattern.test(checkIn) || !isoDatePattern.test(checkOut) || checkOut <= checkIn) {
      throw new BadRequestException('Check-in and check-out must be valid dates, with check-out after check-in.');
    }
    if (!Number.isInteger(nights) || nights < 1 || nights > 60) {
      throw new BadRequestException('Stay duration must be between 1 and 60 nights.');
    }
    if (!Number.isInteger(guests) || guests < 1 || guests > 16) {
      throw new BadRequestException('Guest count must be between 1 and 16.');
    }
    if (!Number.isFinite(totalPaid) || totalPaid <= 0 || totalPaid > 500000) {
      throw new BadRequestException('Invalid booking total amount.');
    }

    const rawPhone = typeof payload.guestPhone === 'string' ? payload.guestPhone.trim() : '';
    const normalizedPhone = rawPhone ? normalizePhoneNumber(rawPhone) : normalizePhoneNumber(user.phone);
    if (rawPhone && !normalizedPhone) {
      throw new BadRequestException('Please enter a valid phone number (7–15 digits).');
    }

    const feedbackChannel = parseChannelPreference(payload.feedbackChannel, 'email');
    if ((feedbackChannel === 'sms' || feedbackChannel === 'whatsapp') && !normalizedPhone) {
      throw new BadRequestException(
        'Please enter a phone number to receive SMS or WhatsApp feedback requests.'
      );
    }

    const codeNum = crypto.randomInt(1000, 9999);
    const confirmationCode = `AUR-${codeNum}-KYO`;
    const specialRequest =
      typeof payload.specialRequest === 'string' && payload.specialRequest.trim().length > 0
        ? payload.specialRequest.trim().slice(0, 400)
        : null;

    try {
      const inserted = await db
        .insert(bookings)
        .values({
          userId: user.id,
          confirmationCode,
          stayId,
          stayName,
          stayImage: stayImage || '/src/assets/images/kyoto_arashiyama_ryokan_1795933441711.jpg',
          neighborhood: neighborhood || 'Kyoto',
          roomName,
          checkIn,
          checkOut,
          checkInTime,
          nights,
          guests,
          totalPaid,
          paymentStatus: 'Paid (Demo)',
          paymentLast4,
          paymentMethod,
          status: 'Confirmed',
          freeCancellation: Boolean(payload.freeCancellation),
          guestPhone: normalizedPhone,
          feedbackChannel,
          specialRequest,
        })
        .returning();

      if (normalizedPhone && !user.phone) {
        await db.update(users).set({ phone: normalizedPhone }).where(eq(users.id, user.id));
      }

      const serialized = serializeBooking(inserted[0], null);
      const emailConfirmation = sendSimulatedBookingConfirmationEmail({
        recipientEmail: user.email,
        recipientName: user.name,
        booking: serialized,
      });

      try {
        await this.notificationsService.notifyUser(
          user.id,
          'booking_created',
          'Booking Confirmed',
          `Your stay at ${serialized.stayName} (${serialized.roomName}) is confirmed. Payment of $${totalPaid.toLocaleString()} received.`,
          serialized.id
        );
        await this.notificationsService.notifyAdmins(
          'booking_created',
          'New Booking',
          `${user.name} booked ${serialized.stayName} (${serialized.roomName}) for ${nights} ${nights === 1 ? 'night' : 'nights'} — $${totalPaid.toLocaleString()}.`,
          serialized.id
        );
      } catch (notifyError) {
        console.error('Failed to create booking notifications:', notifyError);
      }

      return {
        ...serialized,
        emailConfirmation,
      };
    } catch (error) {
      console.error('Database error creating booking:', error);
      throw new InternalServerErrorException('Unable to save your reservation right now.');
    }
  }

  async checkoutAndSendFeedback(
    user: BookingUserIdentity,
    bookingIdRaw: string,
    options: { markCompleted?: boolean } = {}
  ): Promise<{ booking: ReturnType<typeof serializeBooking> }> {
    const bookingId = Number.parseInt(bookingIdRaw, 10);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      throw new BadRequestException('Invalid booking identifier.');
    }

    const existingRows = await db
      .select({ booking: bookings, review: reviews })
      .from(bookings)
      .leftJoin(reviews, eq(bookings.id, reviews.bookingId))
      .where(and(eq(bookings.id, bookingId), eq(bookings.userId, user.id)))
      .limit(1);

    const match = existingRows[0];
    if (!match) {
      throw new NotFoundException('Reservation not found.');
    }
    if (match.booking.status === 'Cancelled') {
      throw new BadRequestException('Cancelled reservations cannot be checked out.');
    }

    const nextStatus = options.markCompleted ? 'Completed' : match.booking.status;

    const updated = await db
      .update(bookings)
      .set({ status: nextStatus })
      .where(and(eq(bookings.id, bookingId), eq(bookings.userId, user.id)))
      .returning();

    const serialized = serializeBooking(updated[0], match.review);

    if (options.markCompleted) {
      try {
        await this.notificationsService.notifyUser(
          user.id,
          'checkout_completed',
          'Checked Out — Rate Your Stay',
          `You've checked out of ${serialized.stayName}. We'd love to hear about your stay!`,
          serialized.id
        );
        await this.notificationsService.notifyAdmins(
          'checkout_completed',
          'Guest Checked Out',
          `${user.name} checked out of ${serialized.stayName} (${serialized.roomName}).`,
          serialized.id
        );
      } catch (notifyError) {
        console.error('Failed to create checkout notifications:', notifyError);
      }
    }

    return { booking: serialized };
  }

  async submitFeedback(
    user: BookingUserIdentity,
    bookingIdRaw: string,
    payload: { rating?: number; comment?: string; channel?: string }
  ) {
    const bookingId = Number.parseInt(bookingIdRaw, 10);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      throw new BadRequestException('Invalid booking identifier.');
    }

    const rating = Number(payload.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new BadRequestException('Rating must be a whole number from 1 to 5 stars.');
    }

    const comment = typeof payload.comment === 'string' ? payload.comment.trim() : '';
    if (comment.length < 3 || comment.length > 1000) {
      throw new BadRequestException('Please enter feedback between 3 and 1000 characters.');
    }

    const allowedChannels = ['email', 'sms', 'whatsapp', 'web'];
    const channel = allowedChannels.includes(payload.channel ?? '')
      ? (payload.channel as string)
      : 'web';

    const existingRows = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, bookingId), eq(bookings.userId, user.id)))
      .limit(1);

    const bookingRow = existingRows[0];
    if (!bookingRow) {
      throw new NotFoundException('Reservation not found.');
    }
    if (bookingRow.status === 'Cancelled') {
      throw new BadRequestException('Cannot submit feedback for a cancelled reservation.');
    }

    try {
      const savedReviews = await db
        .insert(reviews)
        .values({
          bookingId: bookingRow.id,
          userId: user.id,
          stayId: bookingRow.stayId,
          guestName: user.name,
          rating,
          comment,
          channel,
        })
        .onConflictDoUpdate({
          target: reviews.bookingId,
          set: {
            rating,
            comment,
            channel,
          },
        })
        .returning();

      let finalBookingRow = bookingRow;
      if (bookingRow.status === 'Confirmed') {
        const completed = await db
          .update(bookings)
          .set({ status: 'Completed' })
          .where(eq(bookings.id, bookingRow.id))
          .returning();
        if (completed[0]) finalBookingRow = completed[0];
      }

      const savedReview = serializeReview(savedReviews[0]);
      return {
        review: savedReview,
        booking: serializeBooking(finalBookingRow, savedReviews[0]),
      };
    } catch (error) {
      console.error('Database error saving review:', error);
      throw new InternalServerErrorException('Unable to save your feedback right now.');
    }
  }

  async cancelForUser(userId: number, bookingIdRaw: string) {
    const bookingId = Number.parseInt(bookingIdRaw, 10);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      throw new BadRequestException('Invalid booking identifier.');
    }

    try {
      const updated = await db
        .update(bookings)
        .set({ status: 'Cancelled' })
        .where(and(eq(bookings.id, bookingId), eq(bookings.userId, userId)))
        .returning();

      if (!updated[0]) {
        throw new NotFoundException('Reservation not found.');
      }
      return serializeBooking(updated[0], null);
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      console.error('Database error cancelling booking:', error);
      throw new InternalServerErrorException('Unable to cancel reservation right now.');
    }
  }
}
