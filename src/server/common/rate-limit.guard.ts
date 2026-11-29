import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import type { Request, Response } from 'express';

export const RATE_LIMIT_META_KEY = 'aura_rate_limit';
export const SKIP_RATE_LIMIT_KEY = 'aura_skip_rate_limit';

export interface RateLimitOptions {
  limit: number;
  ttlMs: number;
}

export const RateLimit = (limit: number, ttlMs = 60000) =>
  SetMetadata(RATE_LIMIT_META_KEY, { limit, ttlMs } satisfies RateLimitOptions);

export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT_KEY, true);

interface BucketEntry {
  count: number;
  resetAt: number;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly defaultOptions: RateLimitOptions = { limit: 120, ttlMs: 60000 };

  canActivate(context: ExecutionContext): boolean {
    const handler = context.getHandler();
    const cls = context.getClass();

    const skipHandler = Reflect.getMetadata(SKIP_RATE_LIMIT_KEY, handler) as boolean | undefined;
    const skipClass = Reflect.getMetadata(SKIP_RATE_LIMIT_KEY, cls) as boolean | undefined;
    if (skipHandler || skipClass) {
      return true;
    }

    const handlerOpts = Reflect.getMetadata(
      RATE_LIMIT_META_KEY,
      handler
    ) as RateLimitOptions | undefined;
    const classOpts = Reflect.getMetadata(
      RATE_LIMIT_META_KEY,
      cls
    ) as RateLimitOptions | undefined;
    const { limit, ttlMs } = handlerOpts ?? classOpts ?? this.defaultOptions;

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const clientIp =
      (typeof req.ip === 'string' && req.ip) ||
      req.socket?.remoteAddress ||
      'unknown';
    const routeKey = `${clientIp}:${req.method}:${req.path}`;
    const now = Date.now();

    // Opportunistic cleanup to keep bucket memory bounded
    if (this.buckets.size > 5000) {
      for (const [key, entry] of this.buckets.entries()) {
        if (entry.resetAt <= now) {
          this.buckets.delete(key);
        }
      }
    }

    let entry = this.buckets.get(routeKey);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 1, resetAt: now + ttlMs };
      this.buckets.set(routeKey, entry);
    } else {
      entry.count += 1;
    }

    const remaining = Math.max(0, limit - entry.count);
    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (entry.count > limit) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      throw new HttpException(
        'Too many requests. Please wait a moment before trying again.',
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    return true;
  }
}
