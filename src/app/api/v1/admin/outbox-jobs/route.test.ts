import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { listOutboxJobsForAdminMock } = vi.hoisted(() => ({
  listOutboxJobsForAdminMock: vi.fn(),
}));

vi.mock('@/modules/admin', () => ({
  listOutboxJobsForAdmin: listOutboxJobsForAdminMock,
}));

import { GET } from './route';

describe('GET /api/v1/admin/outbox-jobs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects invalid status and returns outbox jobs for admin', async () => {
    const badReq = new Request(
      'http://admin.localhost:3000/api/v1/admin/outbox-jobs?status=unknown',
    );
    expect((await GET(badReq)).status).toBe(400);

    listOutboxJobsForAdminMock.mockResolvedValue({
      items: [{ id: 'job-1', status: 'failed' }],
      nextCursor: null,
    });

    const okReq = new Request('http://admin.localhost:3000/api/v1/admin/outbox-jobs?status=failed');
    const res = await GET(okReq);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.jobs).toHaveLength(1);
    expect(listOutboxJobsForAdminMock).toHaveBeenCalledWith({
      status: 'failed',
      cursor: undefined,
      limit: undefined,
    });
  });
});
