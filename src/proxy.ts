import { NextResponse, type NextRequest } from 'next/server';
import { isAdminHost, resolveHostRouting } from '@/lib/admin-host';

export function proxy(request: NextRequest) {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const { pathname } = request.nextUrl;
  const action = resolveHostRouting(pathname, host);

  if (action.type === 'block_public_admin') {
    return new NextResponse(null, { status: 404 });
  }

  const response =
    action.type === 'rewrite_admin'
      ? NextResponse.rewrite(new URL(action.destination, request.url))
      : NextResponse.next();

  if (isAdminHost(host)) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Cache-Control', 'no-store');
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
