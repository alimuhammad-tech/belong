import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { mockListAuditLogsForAdmin } = vi.hoisted(() => ({
  mockListAuditLogsForAdmin: vi.fn(),
}));

vi.mock('@/modules/identity', async () => {
  const actual = await vi.importActual<typeof import('@/modules/identity')>('@/modules/identity');
  return {
    ...actual,
    listAuditLogsForAdmin: mockListAuditLogsForAdmin,
  };
});

import { AppError } from '@/lib/api-error';
import { GET } from './route';

describe('GET /api/v1/admin/audit-logs', () => {
  it('rejects invalid cursor with 400 BAD_REQUEST', async () => {
    const req = new Request('http://localhost:3000/api/v1/admin/audit-logs?cursor=not-a-uuid');
    const response = await GET(req);
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('BAD_REQUEST');
  });

  it('rejects non-MFA admin with 403 MFA_REQUIRED', async () => {
    mockListAuditLogsForAdmin.mockRejectedValueOnce(
      new AppError(403, 'MFA_REQUIRED', 'Multi-factor authentication is required.'),
    );
    const req = new Request('http://localhost:3000/api/v1/admin/audit-logs?limit=10');
    const response = await GET(req);
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('MFA_REQUIRED');
  });

  it('returns paginated auditLogs and nextCursor for valid MFA admin', async () => {
    mockListAuditLogsForAdmin.mockResolvedValueOnce({ items: [], nextCursor: null });
    const req = new Request('http://localhost:3000/api/v1/admin/audit-logs?limit=25');
    const response = await GET(req);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = (await response.json()) as { auditLogs: unknown[]; nextCursor: string | null };
    expect(body).toEqual({ auditLogs: [], nextCursor: null });
  });
});
