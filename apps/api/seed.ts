import 'dotenv/config';
import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, createPool } from './src/db/index.ts';
import { users } from './src/db/schema.ts';

// Same scheme as src/server/auth/auth.service.ts, so the seeded admin can log
// in through the normal /api/auth/login endpoint.
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function generatePassword(): string {
  return crypto.randomBytes(12).toString('base64url');
}

async function main() {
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

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await createPool().end();
  });
