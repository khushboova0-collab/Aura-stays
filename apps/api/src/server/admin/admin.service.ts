import {
  BadRequestException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { bookings, users } from '../../db/schema.ts';
import { NotificationsService } from '../notifications/notifications.service.ts';

export type AdminBookingStatus = 'Confirmed' | 'Completed' | 'Cancelled';
export type AdminUserRole = 'guest' | 'admin';

@Injectable()
export class AdminService {
  constructor(
    @Inject(NotificationsService) private readonly notificationsService: NotificationsService
  ) {}

  async getDashboardOverview() {
    try {
      const [userRows, bookingRows] = await Promise.all([
        db
          .select({
            id: users.id,
            uid: users.uid,
            email: users.email,
            name: users.name,
            phone: users.phone,
            authProvider: users.authProvider,
            role: users.role,
            createdAt: users.createdAt,
          })
          .from(users)
          .orderBy(desc(users.createdAt)),
        db
          .select({
            id: bookings.id,
            userId: bookings.userId,
            confirmationCode: bookings.confirmationCode,
            stayId: bookings.stayId,
            stayName: bookings.stayName,
            stayImage: bookings.stayImage,
            neighborhood: bookings.neighborhood,
            roomName: bookings.roomName,
            checkIn: bookings.checkIn,
            checkOut: bookings.checkOut,
            checkInTime: bookings.checkInTime,
            nights: bookings.nights,
            guests: bookings.guests,
            totalPaid: bookings.totalPaid,
            paymentStatus: bookings.paymentStatus,
            paymentLast4: bookings.paymentLast4,
            paymentMethod: bookings.paymentMethod,
            status: bookings.status,
            freeCancellation: bookings.freeCancellation,
            guestPhone: bookings.guestPhone,
            feedbackChannel: bookings.feedbackChannel,
            specialRequest: bookings.specialRequest,
            bookedAt: bookings.bookedAt,
            guestName: users.name,
            guestEmail: users.email,
            guestUserPhone: users.phone,
            guestAuthProvider: users.authProvider,
          })
          .from(bookings)
          .leftJoin(users, eq(bookings.userId, users.id))
          .orderBy(desc(bookings.bookedAt)),
      ]);

      const bookingCountsByUser = new Map<number, { count: number; totalSpent: number }>();
      let totalRevenue = 0;
      let confirmedBookings = 0;
      let completedBookings = 0;
      let cancelledBookings = 0;
      let totalNightsBooked = 0;

      for (const b of bookingRows) {
        if (b.status === 'Confirmed') confirmedBookings += 1;
        else if (b.status === 'Completed') completedBookings += 1;
        else if (b.status === 'Cancelled') cancelledBookings += 1;

        if (b.status !== 'Cancelled') {
          totalRevenue += b.totalPaid;
          totalNightsBooked += b.nights;
        }

        const prev = bookingCountsByUser.get(b.userId) ?? { count: 0, totalSpent: 0 };
        bookingCountsByUser.set(b.userId, {
          count: prev.count + 1,
          totalSpent: prev.totalSpent + (b.status !== 'Cancelled' ? b.totalPaid : 0),
        });
      }

      const serializedUsers = userRows.map((u) => {
        const metrics = bookingCountsByUser.get(u.id) ?? { count: 0, totalSpent: 0 };
        return {
          id: u.id,
          uid: u.uid,
          email: u.email,
          name: u.name,
          phone: u.phone ?? undefined,
          authProvider: u.authProvider,
          role: u.role as AdminUserRole,
          bookingsCount: metrics.count,
          totalSpent: metrics.totalSpent,
          createdAt: u.createdAt.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
        };
      });

      const serializedBookings = bookingRows.map((b) => ({
        id: String(b.id),
        userId: b.userId,
        confirmationCode: b.confirmationCode,
        stayId: b.stayId,
        stayName: b.stayName,
        stayImage: b.stayImage,
        neighborhood: b.neighborhood,
        roomName: b.roomName,
        checkIn: b.checkIn,
        checkOut: b.checkOut,
        checkInTime: b.checkInTime ?? undefined,
        nights: b.nights,
        guests: b.guests,
        totalPaid: b.totalPaid,
        paymentStatus: b.paymentStatus,
        paymentLast4: b.paymentLast4,
        paymentMethod: b.paymentMethod,
        status: b.status as AdminBookingStatus,
        freeCancellation: b.freeCancellation,
        guestPhone: b.guestPhone ?? b.guestUserPhone ?? undefined,
        feedbackChannel: b.feedbackChannel,
        specialRequest: b.specialRequest ?? undefined,
        bookedAt: b.bookedAt.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        guestName: b.guestName ?? 'Guest',
        guestEmail: b.guestEmail ?? 'Unknown',
        guestAuthProvider: b.guestAuthProvider ?? 'local',
      }));

      const googleUsersCount = userRows.filter((u) => u.authProvider === 'google').length;

      return {
        stats: {
          totalUsers: userRows.length,
          googleUsersCount,
          localUsersCount: userRows.length - googleUsersCount,
          totalBookings: bookingRows.length,
          confirmedBookings,
          completedBookings,
          cancelledBookings,
          totalRevenue,
          totalNightsBooked,
        },
        users: serializedUsers,
        bookings: serializedBookings,
      };
    } catch (error) {
      console.error('Database error loading admin overview:', error);
      throw new InternalServerErrorException('Unable to load admin dashboard data.');
    }
  }

  async updateBookingStatus(bookingIdRaw: string, nextStatusRaw: string) {
    const bookingId = Number.parseInt(bookingIdRaw, 10);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      throw new BadRequestException('Invalid booking identifier.');
    }

    const allowed: AdminBookingStatus[] = ['Confirmed', 'Completed', 'Cancelled'];
    if (!allowed.includes(nextStatusRaw as AdminBookingStatus)) {
      throw new BadRequestException('Status must be Confirmed, Completed, or Cancelled.');
    }

    try {
      const updated = await db
        .update(bookings)
        .set({ status: nextStatusRaw })
        .where(eq(bookings.id, bookingId))
        .returning();

      if (!updated[0]) {
        throw new NotFoundException('Booking not found.');
      }

      if (nextStatusRaw === 'Completed') {
        const guestRows = await db
          .select()
          .from(users)
          .where(eq(users.id, updated[0].userId))
          .limit(1);
        const guest = guestRows[0];
        if (guest) {
          try {
            await this.notificationsService.notifyUser(
              guest.id,
              'checkout_completed',
              'Checked Out — Rate Your Stay',
              `You've checked out of ${updated[0].stayName}. We'd love to hear about your stay!`,
              String(updated[0].id)
            );
            await this.notificationsService.notifyAdmins(
              'checkout_completed',
              'Guest Checked Out',
              `${guest.name} checked out of ${updated[0].stayName} (${updated[0].roomName}).`,
              String(updated[0].id)
            );
          } catch (notifyError) {
            console.error('Failed to create checkout notifications:', notifyError);
          }
        }
      }

      return { id: String(updated[0].id), status: updated[0].status };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      console.error('Database error updating booking status:', error);
      throw new InternalServerErrorException('Unable to update booking status.');
    }
  }

  async updateUserRole(userIdRaw: string, nextRoleRaw: string, actingAdminId: number) {
    const userId = Number.parseInt(userIdRaw, 10);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new BadRequestException('Invalid user identifier.');
    }
    if (nextRoleRaw !== 'guest' && nextRoleRaw !== 'admin') {
      throw new BadRequestException('Role must be guest or admin.');
    }
    if (userId === actingAdminId && nextRoleRaw !== 'admin') {
      throw new BadRequestException('You cannot remove your own admin privileges.');
    }

    try {
      const updated = await db
        .update(users)
        .set({ role: nextRoleRaw })
        .where(eq(users.id, userId))
        .returning({
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
        });

      if (!updated[0]) {
        throw new NotFoundException('User not found.');
      }
      return updated[0];
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      console.error('Database error updating user role:', error);
      throw new InternalServerErrorException('Unable to update user role.');
    }
  }
}
