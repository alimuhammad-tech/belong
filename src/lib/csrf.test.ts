import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { AppError } from '@/lib/api-error';
import { assertSameAdminOrigin, assertSameOrigin } from './csrf';

describe('assertSameOrigin & assertSameAdminOrigin', () => {
  it('allows matching Origin header', () => {
    const req = new Request('http://localhost:3000/api/v1/addresses', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000' },
    });
    expect(() => assertSameOrigin(req, 'http://localhost:3000')).not.toThrow();
  });

  it('allows matching Referer header when Origin is absent', () => {
    const req = new Request('http://localhost:3000/api/v1/addresses', {
      method: 'POST',
      headers: { referer: 'http://localhost:3000/account' },
    });
    expect(() => assertSameOrigin(req, 'http://localhost:3000')).not.toThrow();
  });

  it('allows admin origin via assertSameAdminOrigin', () => {
    const req = new Request('http://admin.localhost:3000/api/v1/admin/products', {
      method: 'POST',
      headers: { origin: 'http://admin.localhost:3000' },
    });
    expect(() => assertSameAdminOrigin(req)).not.toThrow();
  });

  it('rejects storefront origin on assertSameAdminOrigin', () => {
    const req = new Request('http://admin.localhost:3000/api/v1/admin/products', {
      method: 'POST',
      headers: { origin: 'http://localhost:3000' },
    });
    expect(() => assertSameAdminOrigin(req)).toThrowError(AppError);
  });

  it('rejects mismatched Origin header with 403 FORBIDDEN', () => {
    const req = new Request('http://localhost:3000/api/v1/addresses', {
      method: 'POST',
      headers: { origin: 'https://evil.example.com' },
    });
    expect(() => assertSameOrigin(req, 'http://localhost:3000')).toThrowError(AppError);
  });

  it('rejects missing Origin and Referer headers with 403 FORBIDDEN', () => {
    const req = new Request('http://localhost:3000/api/v1/addresses', {
      method: 'POST',
    });
    expect(() => assertSameOrigin(req, 'http://localhost:3000')).toThrowError(AppError);
  });
});
