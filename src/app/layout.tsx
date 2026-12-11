import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'BELONG',
  description: 'BELONG storefront foundation',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className="m-0 bg-[#0b0b0b] font-sans text-[#f5f0e6] antialiased">{children}</body>
    </html>
  );
}
