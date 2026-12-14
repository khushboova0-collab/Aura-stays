import 'dotenv/config';
import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, createPool } from './src/db/index.ts';
import { users, stays } from './src/db/schema.ts';
import { STAYS_DATA } from '../../packages/shared/src/data/stays.ts';

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function generatePassword(): string {
  return crypto.randomBytes(12).toString('base64url');
}

async function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || 'admin@example.com').trim().toLowerCase();
  const name = (process.env.ADMIN_SEED_NAME || 'Admin').trim();
  const password = process.env.ADMIN_SEED_PASSWORD?.trim() || generatePassword();
  let generatedPassword = !process.env.ADMIN_SEED_PASSWORD?.trim();

  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (existing[0]) {
    const user = existing[0];
    if (user.role === 'admin' && !process.env.ADMIN_SEED_PASSWORD) {
      console.log(`Admin account already exists: ${email} (role already 'admin', password left unchanged).`);
      return;
    }

    const passwordHash = process.env.ADMIN_SEED_PASSWORD ? hashPassword(password) : user.passwordHash;
    await db
      .update(users)
      .set({ role: 'admin', ...(process.env.ADMIN_SEED_PASSWORD ? { passwordHash } : {}) })
      .where(eq(users.id, user.id));

    console.log(`Promoted existing user to admin: ${email}`);
    if (process.env.ADMIN_SEED_PASSWORD) {
      console.log(`Password reset to the value of ADMIN_SEED_PASSWORD.`);
    } else {
      console.log(`Existing password unchanged.`);
      generatedPassword = false;
    }
  } else {
    const passwordHash = hashPassword(password);
    const uid = `local:${crypto.randomUUID()}`;

    await db.insert(users).values({
      uid,
      email,
      name,
      phone: null,
      passwordHash,
      authProvider: 'local',
      role: 'admin',
    });

    console.log(`Created admin account: ${email}`);
  }

  if (generatedPassword) {
    console.log('');
    console.log('--- Admin credentials (save these, shown only once) ---');
    console.log(`Email:    ${email}`);
    console.log(`Password: ${password}`);
    console.log('---------------------------------------------------------');
  }
}

async function seedStays() {
  let inserted = 0;
  let updated = 0;

  for (const stay of STAYS_DATA) {
    const { bookedDates: _, ...rest } = stay;
    const values = {
      id: rest.id,
      name: rest.name,
      destination: rest.destination,
      neighborhood: rest.neighborhood,
      landmarkDistance: rest.landmarkDistance,
      locationIcon: rest.locationIcon,
      architecture: rest.architecture,
      rating: rest.rating,
      reviewCount: rest.reviewCount,
      pricePerNight: rest.pricePerNight,
      originalPricePerNight: rest.originalPricePerNight ?? null,
      discountPercent: rest.discountPercent ?? null,
      taxRate: rest.taxRate,
      badge: rest.badge ?? null,
      freeCancellation: rest.freeCancellation,
      freeCancellationNote: rest.freeCancellationNote ?? null,
      scarcityNote: rest.scarcityNote ?? null,
      superhost: rest.superhost,
      boutiqueSpa: rest.boutiqueSpa,
      breakfastIncluded: rest.breakfastIncluded,
      amenities: rest.amenities as string[],
      highlights: rest.highlights,
      images: rest.images,
      fallbackImage: rest.fallbackImage,
      photoTotalLabel: rest.photoTotalLabel,
      description: rest.description,
      architectNote: rest.architectNote,
      coordsLat: rest.coords.lat,
      coordsLng: rest.coords.lng,
      mapPositionTop: rest.mapPosition.topPercent,
      mapPositionLeft: rest.mapPosition.leftPercent,
      placeId: rest.placeId ?? null,
      googleMapsUri: rest.googleMapsURI ?? null,
      photoAttribution: rest.photoAttribution ?? null,
      isLivePlaceResult: rest.isLivePlaceResult ?? false,
      rooms: rest.rooms,
    };

    const existing = await db.select({ id: stays.id }).from(stays).where(eq(stays.id, rest.id)).limit(1);
    if (existing[0]) {
      await db.update(stays).set(values).where(eq(stays.id, rest.id));
      updated++;
    } else {
      await db.insert(stays).values(values);
      inserted++;
    }
  }

  console.log(`Stays: ${inserted} inserted, ${updated} updated.`);
}

async function main() {
  console.log('Seeding database…');
  await Promise.all([seedAdmin(), seedStays()]);
  console.log('Done.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await createPool().end();
  });
