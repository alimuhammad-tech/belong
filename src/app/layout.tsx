import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { CartProvider } from '@/components/CartContext';
import { CartDrawer } from '@/components/CartDrawer';
import { getServerEnv } from '@/lib/env';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const { APP_URL } = getServerEnv();

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: 'BELONG — Handcrafted Bags & Everyday Silhouettes',
    template: '%s | BELONG',
  },
  description:
    'Explore BELONG Entry and Core bag collections — ready-to-ship essentials and numbered pre-order editions.',
  openGraph: {
    type: 'website',
    siteName: 'BELONG',
    title: 'BELONG — Handcrafted Bags & Everyday Silhouettes',
    description:
      'Explore BELONG Entry and Core bag collections — ready-to-ship essentials and numbered pre-order editions.',
    url: APP_URL,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BELONG — Handcrafted Bags & Everyday Silhouettes',
    description:
      'Explore BELONG Entry and Core bag collections — ready-to-ship essentials and numbered pre-order editions.',
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={plusJakarta.variable}>
      <body className="m-0 bg-[#0b0b0b] font-sans text-[#f5f0e6] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[#f5f0e6] focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:uppercase focus:tracking-[0.16em] focus:text-[#0b0b0b]"
        >
          Skip to main content
        </a>
        <CartProvider>
          {children}
          <CartDrawer />
        </CartProvider>
      </body>
    </html>
  );
}
