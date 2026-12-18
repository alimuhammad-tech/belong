import { describe, expect, it } from 'vitest';
import { isAdminHost, resolveHostRouting } from './admin-host';

describe('admin. subdomain routing (ADR 0003)', () => {
  it('detects admin.* hosts case-insensitively', () => {
    expect(isAdminHost('admin.belong.in')).toBe(true);
    expect(isAdminHost('ADMIN.localhost:3000')).toBe(true);
    expect(isAdminHost('belong.in')).toBe(false);
    expect(isAdminHost('localhost:3000')).toBe(false);
    expect(isAdminHost(null)).toBe(false);
  });

  it('blocks /admin and /api/v1/admin paths on the public storefront host', () => {
    expect(resolveHostRouting('/admin', 'belong.in')).toEqual({ type: 'block_public_admin' });
    expect(resolveHostRouting('/admin/products', 'localhost:3000')).toEqual({
      type: 'block_public_admin',
    });
    expect(resolveHostRouting('/api/v1/admin/products', 'belong.in')).toEqual({
      type: 'block_public_admin',
    });
    expect(resolveHostRouting('/api/v1/admin/audit-logs', 'localhost:3000')).toEqual({
      type: 'block_public_admin',
    });
    expect(resolveHostRouting('/products', 'belong.in')).toEqual({ type: 'allow' });
  });

  it('rewrites admin.* root and subpaths to /admin/*', () => {
    expect(resolveHostRouting('/', 'admin.belong.in')).toEqual({
      type: 'rewrite_admin',
      destination: '/admin/products',
    });
    expect(resolveHostRouting('/products', 'admin.localhost:3000')).toEqual({
      type: 'rewrite_admin',
      destination: '/admin/products',
    });
    expect(resolveHostRouting('/api/v1/admin/products', 'admin.belong.in')).toEqual({
      type: 'allow',
    });
  });
});
