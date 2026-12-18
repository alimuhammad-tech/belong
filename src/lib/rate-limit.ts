import 'server-only';
import { AppError } from '@/lib/api-error';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/**
 * Enforces a bounded in-memory rate limit per key (SECURITY.md).
 */
export function assertRateLimit(key: string, maxRequests: number, windowMs: number): void {
  const now = Date.now();

  if (buckets.size > 10_000) {
    for (const [k, b] of buckets.entries()) {
      if (b.resetAt <= now) {
        buckets.delete(k);
      }
    }
  }

  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  if (current.count >= maxRequests) {
    throw new AppError(429, 'RATE_LIMITED', 'Too many requests. Please try again shortly.');
  }

  current.count += 1;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}
