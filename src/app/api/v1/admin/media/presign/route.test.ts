import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { requireAdminWithMfaMock, getServerEnvMock } = vi.hoisted(() => ({
  requireAdminWithMfaMock: vi.fn(),
  getServerEnvMock: vi.fn(),
}));

vi.mock('@/modules/identity', () => ({
  requireAdminWithMfa: requireAdminWithMfaMock,
}));

vi.mock('@/lib/env', () => ({
  getServerEnv: getServerEnvMock,
}));

import { POST } from './route';

describe('POST /api/v1/admin/media/presign', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminWithMfaMock.mockResolvedValue({ userId: 'admin-1', role: 'admin', aal: 'aal2' });
    getServerEnvMock.mockReturnValue({
      ADMIN_URL: 'http://admin.localhost:3000',
      R2_ACCOUNT_ID: 'acct-123',
      R2_ACCESS_KEY_ID: 'key-123',
      R2_SECRET_ACCESS_KEY: 'secret-123',
      R2_BUCKET_NAME: 'belong-media',
      R2_PUBLIC_BASE_URL: 'https://media.belong.example',
    });
  });

  it('rejects cross-origin requests and oversized images, returns presigned URL on valid request', async () => {
    const cross = new Request('http://admin.localhost:3000/api/v1/admin/media/presign', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
      body: JSON.stringify({ contentType: 'image/webp', sizeBytes: 1024 }),
    });
    expect((await POST(cross)).status).toBe(403);

    const tooLarge = new Request('http://admin.localhost:3000/api/v1/admin/media/presign', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://admin.localhost:3000' },
      body: JSON.stringify({ contentType: 'image/webp', sizeBytes: 15 * 1024 * 1024 }),
    });
    expect((await POST(tooLarge)).status).toBe(422);

    const valid = new Request('http://admin.localhost:3000/api/v1/admin/media/presign', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://admin.localhost:3000' },
      body: JSON.stringify({ contentType: 'image/webp', sizeBytes: 250_000, scope: 'products' }),
    });
    const res = await POST(valid);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      uploadUrl: string;
      objectKey: string;
      publicUrl: string;
      mediaType: string;
    };
    expect(body.uploadUrl).toContain('acct-123.r2.cloudflarestorage.com/belong-media/products/');
    expect(body.uploadUrl).toContain('X-Amz-Signature=');
    expect(body.objectKey).toMatch(/^products\/.*\.webp$/);
    expect(body.publicUrl).toBe(`https://media.belong.example/${body.objectKey}`);
    expect(body.mediaType).toBe('image');
  });

  it('returns 503 when R2 environment variables are missing', async () => {
    getServerEnvMock.mockReturnValue({ ADMIN_URL: 'http://admin.localhost:3000' });
    const req = new Request('http://admin.localhost:3000/api/v1/admin/media/presign', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://admin.localhost:3000' },
      body: JSON.stringify({ contentType: 'image/webp', sizeBytes: 1024 }),
    });
    expect((await POST(req)).status).toBe(503);
  });
});
