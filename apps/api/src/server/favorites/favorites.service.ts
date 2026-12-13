import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { favorites } from '../../db/schema.ts';

@Injectable()
export class FavoritesService {
  async listStayIds(userId: number): Promise<string[]> {
    try {
      const rows = await db
        .select({ stayId: favorites.stayId })
        .from(favorites)
        .where(eq(favorites.userId, userId));
      return rows.map((r) => r.stayId);
    } catch (error) {
      console.error('Database error fetching favorites:', error);
      throw new InternalServerErrorException('Unable to load saved stays.');
    }
  }

  async toggleStay(userId: number, stayIdRaw: string) {
    const stayId = stayIdRaw.trim();
    if (!stayId || stayId.length > 120) {
      throw new BadRequestException('Invalid stay identifier.');
    }

    try {
      const existing = await db
        .select()
        .from(favorites)
        .where(and(eq(favorites.userId, userId), eq(favorites.stayId, stayId)))
        .limit(1);

      let favorited: boolean;
      if (existing.length > 0) {
        await db
          .delete(favorites)
          .where(and(eq(favorites.userId, userId), eq(favorites.stayId, stayId)));
        favorited = false;
      } else {
        await db
          .insert(favorites)
          .values({ userId, stayId })
          .onConflictDoNothing({ target: [favorites.userId, favorites.stayId] });
        favorited = true;
      }

      const stayIds = await this.listStayIds(userId);
      return { favorited, stayIds };
    } catch (error) {
      console.error('Database error toggling favorite:', error);
      throw new InternalServerErrorException('Unable to update saved stays.');
    }
  }
}
