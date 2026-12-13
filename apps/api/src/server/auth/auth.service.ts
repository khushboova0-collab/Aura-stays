import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import jwt from 'jsonwebtoken';
import { db } from '../../db/index.ts';
import { users } from '../../db/schema.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { normalizePhoneNumber } from '../bookings/feedback-invite.ts';
import type { AuthUser } from '../types.ts';

interface JwtPayloadShape {
  sub: number;
  uid: string;
  email: string;
  jti: string;
  exp?: number;
}

const RUNTIME_JWT_FALLBACK = crypto.randomBytes(32).toString('hex');
const INITIAL_ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL || 'varathekhushboo7@gmail.com'
)
  .trim()
  .toLowerCase();

function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : RUNTIME_JWT_FALLBACK;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function toPublicUser(row: typeof users.$inferSelect): AuthUser {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    name: row.name,
    phone: row.phone ?? null,
    authProvider: row.authProvider,
    role: row.role,
  };
}

@Injectable()
export class AuthService {
  // In-memory revocation list for logged-out JWTs (jti -> exp epoch ms)
  private readonly revokedTokens = new Map<string, number>();

  private pruneRevokedTokens(): void {
    const now = Date.now();
    for (const [jti, expMs] of this.revokedTokens.entries()) {
      if (expMs <= now) {
        this.revokedTokens.delete(jti);
      }
    }
  }

  private signToken(user: AuthUser): string {
    const jti = crypto.randomUUID();
    return jwt.sign(
      {
        sub: user.id,
        uid: user.uid,
        email: user.email,
        jti,
      },
      getJwtSecret(),
      {
        algorithm: 'HS256',
        expiresIn: '7d',
        issuer: 'aura-stays-api',
      }
    );
  }

  private async upsertGoogleUser(decoded: {
    uid: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  }): Promise<AuthUser> {
    const email = (decoded.email ?? '').trim().toLowerCase();
    if (!email) {
      throw new BadRequestException('Google account did not provide an email address.');
    }

    const name = (decoded.name ?? email.split('@')[0] ?? 'Aura Guest').trim().slice(0, 80);
    const shouldBeAdmin = email === INITIAL_ADMIN_EMAIL && decoded.email_verified !== false;

    const byUid = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    if (byUid[0]) {
      const nextRole = shouldBeAdmin ? 'admin' : byUid[0].role;
      const updated = await db
        .update(users)
        .set({
          email,
          name,
          role: nextRole,
        })
        .where(eq(users.id, byUid[0].id))
        .returning();
      return toPublicUser(updated[0]);
    }

    const byEmail = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (byEmail[0]) {
      const nextRole = shouldBeAdmin ? 'admin' : byEmail[0].role;
      const updated = await db
        .update(users)
        .set({
          uid: decoded.uid,
          name: byEmail[0].name || name,
          authProvider: 'google',
          role: nextRole,
        })
        .where(eq(users.id, byEmail[0].id))
        .returning();
      return toPublicUser(updated[0]);
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        name,
        authProvider: 'google',
        role: shouldBeAdmin ? 'admin' : 'guest',
      })
      .returning();

    return toPublicUser(inserted[0]);
  }

  async registerLocal(input: {
    name?: string;
    email?: string;
    password?: string;
    phone?: string;
  }) {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';
    const rawPhone = typeof input.phone === 'string' ? input.phone.trim() : '';
    const normalizedPhone = rawPhone ? normalizePhoneNumber(rawPhone) : null;

    if (name.length < 2 || name.length > 80) {
      throw new BadRequestException('Full name must be between 2 and 80 characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Please enter a valid email address.');
    }
    if (password.length < 8 || password.length > 128) {
      throw new BadRequestException('Password must be at least 8 characters long.');
    }
    if (rawPhone && !normalizedPhone) {
      throw new BadRequestException('Please enter a valid phone number with country code (7–15 digits).');
    }

    let existing: (typeof users.$inferSelect)[] = [];
    let existingAdmins: { id: number }[] = [];
    try {
      [existing, existingAdmins] = await Promise.all([
        db.select().from(users).where(eq(users.email, email)).limit(1),
        db.select({ id: users.id }).from(users).where(eq(users.role, 'admin')).limit(1),
      ]);
    } catch (error) {
      console.error('Database error checking existing user:', error);
      throw new InternalServerErrorException('Unable to complete registration right now.');
    }

    if (existing.length > 0) {
      throw new ConflictException('An account with this email already exists.');
    }

    const passwordHash = hashPassword(password);
    const uid = `local:${crypto.randomUUID()}`;
    const assignInitialAdmin =
      email === INITIAL_ADMIN_EMAIL && existingAdmins.length === 0;

    try {
      const inserted = await db
        .insert(users)
        .values({
          uid,
          email,
          name,
          phone: normalizedPhone,
          passwordHash,
          authProvider: 'local',
          role: assignInitialAdmin ? 'admin' : 'guest',
        })
        .returning();

      const publicUser = toPublicUser(inserted[0]);
      const token = this.signToken(publicUser);
      return { token, user: publicUser };
    } catch (error: unknown) {
      const pgCode =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (pgCode === '23505') {
        throw new ConflictException('An account with this email already exists.');
      }
      console.error('Database error inserting new user:', error);
      throw new InternalServerErrorException('Unable to create account right now.');
    }
  }

  async loginLocal(input: { email?: string; password?: string }) {
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';

    if (!email || !password) {
      throw new BadRequestException('Email and password are required.');
    }

    let rows: (typeof users.$inferSelect)[] = [];
    try {
      rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    } catch (error) {
      console.error('Database error during login:', error);
      throw new InternalServerErrorException('Unable to sign in right now.');
    }

    const userRow = rows[0];
    if (!userRow || !userRow.passwordHash || !verifyPassword(password, userRow.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const publicUser = toPublicUser(userRow);
    const token = this.signToken(publicUser);
    return { token, user: publicUser };
  }

  async syncFirebaseUser(idToken: string): Promise<{ token: string; user: AuthUser }> {
    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(idToken);
    } catch {
      throw new UnauthorizedException('Invalid or expired Google sign-in token.');
    }

    try {
      const publicUser = await this.upsertGoogleUser(decoded);
      const token = this.signToken(publicUser);
      return { token, user: publicUser };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      console.error('Database error syncing Google user:', error);
      throw new InternalServerErrorException('Unable to complete Google sign-in.');
    }
  }

  async verifyBearerToken(
    token: string
  ): Promise<{ user: AuthUser; jti?: string; exp?: number }> {
    this.pruneRevokedTokens();

    // First try local Aura Stays JWT
    try {
      const payload = jwt.verify(token, getJwtSecret(), {
        algorithms: ['HS256'],
        issuer: 'aura-stays-api',
      }) as unknown as JwtPayloadShape;

      if (payload.jti && this.revokedTokens.has(payload.jti)) {
        throw new UnauthorizedException('Session has been logged out.');
      }

      const rows = await db
        .select()
        .from(users)
        .where(eq(users.id, Number(payload.sub)))
        .limit(1);

      if (!rows[0]) {
        throw new UnauthorizedException('Account no longer exists.');
      }

      return {
        user: toPublicUser(rows[0]),
        jti: payload.jti,
        exp: payload.exp,
      };
    } catch (err) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      // Fall through to Firebase ID Token verification
    }

    try {
      const decoded = await adminAuth.verifyIdToken(token);
      const publicUser = await this.upsertGoogleUser(decoded);
      return { user: publicUser };
    } catch {
      throw new UnauthorizedException('Unauthorized: Invalid or expired token.');
    }
  }

  async updateProfile(userId: number, input: { name?: string; phone?: string | null }) {
    const updates: Partial<typeof users.$inferInsert> = {};

    if (typeof input.name === 'string') {
      const trimmedName = input.name.trim();
      if (trimmedName.length < 2 || trimmedName.length > 80) {
        throw new BadRequestException('Name must be between 2 and 80 characters.');
      }
      updates.name = trimmedName;
    }

    if (input.phone !== undefined) {
      const rawPhone = typeof input.phone === 'string' ? input.phone.trim() : '';
      if (!rawPhone) {
        updates.phone = null;
      } else {
        const normalized = normalizePhoneNumber(rawPhone);
        if (!normalized) {
          throw new BadRequestException(
            'Please enter a valid phone number (7–15 digits, e.g. +819012345678).'
          );
        }
        updates.phone = normalized;
      }
    }

    if (Object.keys(updates).length === 0) {
      const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!rows[0]) {
        throw new UnauthorizedException('Account no longer exists.');
      }
      return toPublicUser(rows[0]);
    }

    const updated = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, userId))
      .returning();

    if (!updated[0]) {
      throw new UnauthorizedException('Account no longer exists.');
    }

    return toPublicUser(updated[0]);
  }

  revokeToken(jti?: string, expSeconds?: number): void {
    if (!jti) return;
    const expMs = expSeconds ? expSeconds * 1000 : Date.now() + 7 * 24 * 60 * 60 * 1000;
    this.revokedTokens.set(jti, expMs);
  }
}
