import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { reviews } from '../../db/schema.ts';

export interface SerializedReview {
  id: string;
  bookingId: string;
  stayId: string;
  guestName: string;
  rating: number;
  comment: string;
  channel: string;
  createdAt: string;
}

export function serializeReview(row: typeof reviews.$inferSelect): SerializedReview {
  return {
    id: String(row.id),
    bookingId: String(row.bookingId),
    stayId: row.stayId,
    guestName: row.guestName,
    rating: row.rating,
    comment: row.comment,
    channel: row.channel,
    createdAt: row.createdAt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
  };
}

@Injectable()
export class ReviewsService {
  async listByStay(stayId?: string): Promise<SerializedReview[]> {
    try {
      const rows = stayId?.trim()
        ? await db
            .select()
            .from(reviews)
            .where(eq(reviews.stayId, stayId.trim()))
            .orderBy(desc(reviews.createdAt))
        : await db.select().from(reviews).orderBy(desc(reviews.createdAt));

      return rows.map(serializeReview);
    } catch (error) {
      console.error('Database error loading reviews:', error);
      throw new InternalServerErrorException('Unable to load guest reviews right now.');
    }
  }
}
