import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { notifications, users } from '../../db/schema.ts';

export type NotificationType = 'booking_created' | 'checkout_completed';

function serializeNotification(row: typeof notifications.$inferSelect) {
  return {
    id: String(row.id),
    type: row.type as NotificationType,
    title: row.title,
    body: row.body,
    bookingId: row.bookingId ?? undefined,
    read: row.read,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class NotificationsService {
  async listForUser(userId: number) {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    return rows.map(serializeNotification);
  }

  async markAllRead(userId: number): Promise<void> {
    await db.update(notifications).set({ read: true }).where(eq(notifications.userId, userId));
  }

  async notifyUser(
    userId: number,
    type: NotificationType,
    title: string,
    body: string,
    bookingId?: string
  ): Promise<void> {
    await db.insert(notifications).values({ userId, type, title, body, bookingId: bookingId ?? null });
  }

  async notifyAdmins(
    type: NotificationType,
    title: string,
    body: string,
    bookingId?: string
  ): Promise<void> {
    const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin'));
    if (admins.length === 0) return;
    await db.insert(notifications).values(
      admins.map((admin) => ({ userId: admin.id, type, title, body, bookingId: bookingId ?? null }))
    );
  }
}
