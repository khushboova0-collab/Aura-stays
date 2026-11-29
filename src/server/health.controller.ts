import { Controller, Get } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import firebaseConfig from '../../firebase-applet-config.json';
import { SkipRateLimit } from './common/rate-limit.guard.ts';
import { db } from '../db/index.ts';

@Controller('health')
@SkipRateLimit()
export class HealthController {
  @Get()
  async checkHealth() {
    let dbHealthy = false;
    try {
      await db.execute(sql`SELECT 1`);
      dbHealthy = true;
    } catch {
      dbHealthy = false;
    }

    const rawMapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ?? '';
    const mapsConfigured = /^AIza[0-9A-Za-z_-]{30,}$/.test(rawMapsKey);
    const googleAuthConfigured = Boolean(
      firebaseConfig?.projectId && firebaseConfig?.apiKey && firebaseConfig?.oAuthClientId
    );

    return {
      status: dbHealthy ? 'ok' : 'degraded',
      service: 'aura-stays-nestjs-api',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      checks: {
        database: dbHealthy ? 'ok' : 'unavailable',
        googleMaps: {
          configured: mapsConfigured,
          mode: mapsConfigured ? 'live' : 'curated-fallback',
        },
        googleAuth: {
          configured: googleAuthConfigured,
        },
      },
    };
  }
}
