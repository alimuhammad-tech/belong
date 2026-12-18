import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { processOutboxJobsMock, getServerEnvMock } = vi.hoisted(() => ({
  processOutboxJobsMock: vi.fn(),
  getServerEnvMock: vi.fn(),
}));

vi.mock('@/modules/notifications', () => ({
  processOutboxJobs: processOutboxJobsMock,
}));

vi.mock('@/lib/env', () => ({
  getServerEnv: getServerEnvMock,
}));

import { POST } from './route';

describe('POST /api/v1/internal/outbox/run', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getServerEnvMock.mockReturnValue({
      OUTBOX_RUNNER_SECRET: 'super-secret-runner-token',
    });
  });

  it('rejects missing or invalid bearer tokens and runs processor with valid token', async () => {
    const missingAuth = new Request('http://localhost:3000/api/v1/internal/outbox/run', {
      method: 'POST',
    });
    expect((await POST(missingAuth)).status).toBe(401);

    const wrongAuth = new Request('http://localhost:3000/api/v1/internal/outbox/run', {
      method: 'POST',
      headers: { authorization: 'Bearer wrong-token' },
    });
    expect((await POST(wrongAuth)).status).toBe(403);

    processOutboxJobsMock.mockResolvedValue({
      claimed: 2,
      succeeded: 1,
      retried: 1,
      failed: 0,
    });

    const okReq = new Request('http://localhost:3000/api/v1/internal/outbox/run', {
      method: 'POST',
      headers: {
        authorization: 'Bearer super-secret-runner-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ limit: 15 }),
    });
    const okRes = await POST(okReq);
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body).toEqual({ claimed: 2, succeeded: 1, retried: 1, failed: 0 });
    expect(processOutboxJobsMock).toHaveBeenCalledWith({ limit: 15 });
  });
});
