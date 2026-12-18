import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const mockQueryRaw = vi.fn();
vi.mock('@/lib/db', () => ({
  getDb: () => ({ $queryRaw: mockQueryRaw }),
}));

import { checkDatabaseReadiness, GET } from './route';

describe('GET /api/v1/health/ready', () => {
  it('returns true when database query succeeds', async () => {
    const ready = await checkDatabaseReadiness(async () => [{ '?column?': 1 }]);
    expect(ready).toBe(true);
  });

  it('returns false when database query throws', async () => {
    const ready = await checkDatabaseReadiness(async () => {
      throw new Error('connection refused');
    });
    expect(ready).toBe(false);
  });

  it('returns 200 ok with no-store header when DB is connected', async () => {
    mockQueryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');

    const body = (await response.json()) as Record<string, unknown>;
    expect(body.status).toBe('ok');
    expect(body.database).toBe('connected');
    expect(Object.keys(body).sort()).toEqual(['database', 'status', 'timestamp']);
  });

  it('returns 503 degraded with no-store header and no leaked details when DB is unavailable', async () => {
    mockQueryRaw.mockRejectedValueOnce(new Error('postgres://secret-connection-string'));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');

    const body = (await response.json()) as Record<string, unknown>;
    expect(body.status).toBe('degraded');
    expect(body.database).toBe('unavailable');
    expect(Object.keys(body).sort()).toEqual(['database', 'status', 'timestamp']);
  });
});
