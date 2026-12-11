import { describe, expect, it } from 'vitest';
import { GET } from './route';

describe('GET /api/v1/health/live', () => {
  it('returns 200 with minimal liveness payload and no-store header', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');

    const body = (await response.json()) as Record<string, unknown>;
    expect(body.status).toBe('ok');
    expect(body.service).toBe('belong-web');
    expect(typeof body.timestamp).toBe('string');
    expect(Object.keys(body).sort()).toEqual(['service', 'status', 'timestamp']);
  });
});
