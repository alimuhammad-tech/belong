import Link from 'next/link';
import type { CollectionDto } from '@/modules/catalogue';

interface StorefrontHeaderProps {
  collections?: CollectionDto[];
}

export function StorefrontHeader({ collections = [] }: StorefrontHeaderProps) {
  const navCollections =
    collections.length > 0
      ? collections
      : [
          { id: 'entry', slug: 'entry', title: 'Entry', description: null },
          { id: 'core', slug: 'core', title: 'Core', description: null },
        ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#f5f0e6]/15 bg-[#0b0b0b]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Link
          href="/"
          className="text-lg font-medium tracking-[0.22em] text-[#f5f0e6] no-underline"
        >
          BELONG
        </Link>
        <nav
          aria-label="Primary"
          className="flex items-center gap-5 text-xs uppercase tracking-[0.16em]"
        >
          <Link href="/products" className="text-[#f5f0e6]/80 hover:text-[#f5f0e6]">
            All Bags
          </Link>
          {navCollections.map((c) => (
            <Link
              key={c.slug}
              href={`/products?collection=${c.slug}`}
              className="text-[#f5f0e6]/80 hover:text-[#f5f0e6]"
            >
              {c.title}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
