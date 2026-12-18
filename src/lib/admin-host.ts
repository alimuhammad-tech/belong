/**
 * Determines whether the incoming Host header targets the dedicated admin subdomain (ADR 0003).
 */
export function isAdminHost(hostHeader: string | null): boolean {
  if (!hostHeader) {
    return false;
  }
  const hostname = hostHeader.split(',')[0]?.trim().split(':')[0]?.toLowerCase() ?? '';
  return hostname.startsWith('admin.');
}

export type HostRoutingAction =
  | { type: 'allow' }
  | { type: 'block_public_admin' }
  | { type: 'rewrite_admin'; destination: string };

/**
 * Computes host-based routing action for admin.* vs. public storefront hosts.
 */
export function resolveHostRouting(pathname: string, hostHeader: string | null): HostRoutingAction {
  const adminHost = isAdminHost(hostHeader);

  if (!adminHost) {
    if (
      pathname === '/admin' ||
      pathname.startsWith('/admin/') ||
      pathname === '/api/v1/admin' ||
      pathname.startsWith('/api/v1/admin/')
    ) {
      return { type: 'block_public_admin' };
    }
    return { type: 'allow' };
  }

  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_next/') ||
    pathname === '/favicon.ico' ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  ) {
    return { type: 'allow' };
  }

  const destination = pathname === '/' ? '/admin/products' : `/admin${pathname}`;
  return { type: 'rewrite_admin', destination };
}
