import 'server-only';
import { AppError } from '@/lib/api-error';
import { getServerEnv } from '@/lib/env';

/**
 * Verifies Origin (or Referer fallback) matches APP_URL on cookie-authenticated mutations.
 */
export function assertSameOrigin(request: Request, allowedOrigin?: string): void {
  const expectedOrigin = allowedOrigin ?? new URL(getServerEnv().APP_URL).origin;
  const originHeader = request.headers.get('origin');

  if (originHeader) {
    if (originHeader !== expectedOrigin) {
      throw new AppError(403, 'FORBIDDEN', 'Invalid request origin.');
    }
    return;
  }

  const refererHeader = request.headers.get('referer');
  if (refererHeader) {
    try {
      const refererOrigin = new URL(refererHeader).origin;
      if (refererOrigin === expectedOrigin) {
        return;
      }
    } catch {
      // Invalid Referer URL falls through to 403.
    }
  }

  throw new AppError(403, 'FORBIDDEN', 'Missing or invalid request origin.');
}
