import { Injectable } from '@nestjs/common';
import { and, eq, ne } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { stays, bookings } from '../../db/schema.ts';
import type { Stay, RoomOption, StayHighlight } from '@aura-stays/shared';

type StayRow = typeof stays.$inferSelect;

function expandDateRange(checkIn: string, checkOut: string): string[] {
  const dates: string[] = [];
  const current = new Date(`${checkIn}T00:00:00`);
  const end = new Date(`${checkOut}T00:00:00`);
  while (current < end) {
    dates.push(current.toISOString().slice(0, 10));
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

function rowToStay(row: StayRow, bookedDates: string[]): Stay {
  return {
    id: row.id,
    name: row.name,
    destination: row.destination,
    neighborhood: row.neighborhood,
    landmarkDistance: row.landmarkDistance,
    locationIcon: row.locationIcon,
    architecture: row.architecture as Stay['architecture'],
    rating: row.rating,
    reviewCount: row.reviewCount,
    pricePerNight: row.pricePerNight,
    originalPricePerNight: row.originalPricePerNight ?? undefined,
    discountPercent: row.discountPercent ?? undefined,
    taxRate: row.taxRate,
    badge: (row.badge as Stay['badge']) ?? undefined,
    freeCancellation: row.freeCancellation,
    freeCancellationNote: row.freeCancellationNote ?? undefined,
    scarcityNote: row.scarcityNote ?? undefined,
    superhost: row.superhost,
    boutiqueSpa: row.boutiqueSpa,
    breakfastIncluded: row.breakfastIncluded,
    amenities: (row.amenities ?? []) as Stay['amenities'],
    highlights: ((row.highlights as StayHighlight[]) ?? []),
    images: row.images ?? [],
    fallbackImage: row.fallbackImage,
    photoTotalLabel: row.photoTotalLabel,
    description: row.description,
    architectNote: row.architectNote,
    coords: { lat: row.coordsLat, lng: row.coordsLng },
    mapPosition: { topPercent: row.mapPositionTop, leftPercent: row.mapPositionLeft },
    placeId: row.placeId ?? undefined,
    googleMapsURI: row.googleMapsUri ?? undefined,
    photoAttribution: (row.photoAttribution as Stay['photoAttribution']) ?? undefined,
    isLivePlaceResult: row.isLivePlaceResult,
    rooms: ((row.rooms as RoomOption[]) ?? []),
    bookedDates,
  };
}

@Injectable()
export class StaysService {
  async listAll(): Promise<Stay[]> {
    const [stayRows, bookingRows] = await Promise.all([
      db.select().from(stays),
      db
        .select({
          stayId: bookings.stayId,
          checkIn: bookings.checkIn,
          checkOut: bookings.checkOut,
        })
        .from(bookings)
        .where(ne(bookings.status, 'Cancelled')),
    ]);

    const bookedByStay = new Map<string, Set<string>>();
    for (const b of bookingRows) {
      if (!bookedByStay.has(b.stayId)) bookedByStay.set(b.stayId, new Set());
      for (const d of expandDateRange(b.checkIn, b.checkOut)) {
        bookedByStay.get(b.stayId)!.add(d);
      }
    }

    return stayRows.map((row) =>
      rowToStay(row, Array.from(bookedByStay.get(row.id) ?? []).sort())
    );
  }

  async findById(id: string): Promise<Stay | null> {
    const [row] = await db.select().from(stays).where(eq(stays.id, id)).limit(1);
    if (!row) return null;

    const bookingRows = await db
      .select({ checkIn: bookings.checkIn, checkOut: bookings.checkOut })
      .from(bookings)
      .where(and(eq(bookings.stayId, id), ne(bookings.status, 'Cancelled')));

    const bookedSet = new Set<string>();
    for (const b of bookingRows) {
      for (const d of expandDateRange(b.checkIn, b.checkOut)) bookedSet.add(d);
    }

    return rowToStay(row, Array.from(bookedSet).sort());
  }
}
