import type { NextConfig } from 'next';

function getSupabaseOrigin(): string | null {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) {
    return null;
  }
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

const isProduction = process.env.NODE_ENV === 'production';
const supabaseOrigin = getSupabaseOrigin();
const connectSrcParts = ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com'];
if (supabaseOrigin) {
  connectSrcParts.push(supabaseOrigin);
}
const connectSrc = `connect-src ${connectSrcParts.join(' ')}`;
// Note: 'unsafe-inline' is a temporary Next.js compatibility tradeoff; migrate to nonce-based CSP
// before high-scale production traffic.
const scriptSrc = isProduction
  ? "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com"
  : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com";

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ...(isProduction
    ? [
        {
          key: 'Strict-Transport-Security',
          value: 'max-age=31536000; includeSubDomains',
        },
      ]
    : []),
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      connectSrc,
      scriptSrc,
      "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join('; '),
  },
];

const adminIsolationHeaders = [
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      {
        source: '/admin/:path*',
        headers: adminIsolationHeaders,
      },
      {
        source: '/api/v1/admin/:path*',
        headers: adminIsolationHeaders,
      },
    ];
  },
};

export default nextConfig;
