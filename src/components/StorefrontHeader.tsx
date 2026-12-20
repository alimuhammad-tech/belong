'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useCart } from '@/components/CartContext';
import type { CollectionDto } from '@/modules/catalogue/catalogue.types';

interface StorefrontHeaderProps {
  collections?: CollectionDto[];
  transparentOnTop?: boolean;
}

export function StorefrontHeader({
  collections = [],
  transparentOnTop = false,
}: StorefrontHeaderProps) {
  const router = useRouter();
  const { itemCount, openDrawer } = useCart();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navCollections =
    collections.length > 0
      ? collections
      : [
          { id: 'entry', slug: 'entry', title: 'Entry', description: null },
          { id: 'core', slug: 'core', title: 'Core', description: null },
        ];

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setSearchOpen(false);
    setMobileOpen(false);
    router.push(trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : '/products');
  };

  const isTransparent = transparentOnTop && !scrolled && !mobileOpen && !searchOpen;

  return (
    <header
      className={`sticky top-0 z-30 border-b transition-colors duration-300 ${
        isTransparent
          ? 'border-transparent bg-[#0b0b0b]/45 backdrop-blur-sm'
          : 'border-[#f5f0e6]/15 bg-[#0b0b0b]/95 backdrop-blur'
      }`}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center text-[#f5f0e6] lg:hidden"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              {mobileOpen ? (
                <path
                  d="M4 4L16 16M16 4L4 16"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="square"
                />
              ) : (
                <path
                  d="M3 5H17M3 10H17M3 15H17"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="square"
                />
              )}
            </svg>
          </button>

          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-base font-medium tracking-[0.24em] text-[#f5f0e6] no-underline"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 64 64"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect
                x="4"
                y="4"
                width="56"
                height="56"
                rx="10"
                stroke="currentColor"
                strokeWidth="3.5"
              />
              <text
                x="32"
                y="43"
                textAnchor="middle"
                fontSize="30"
                fontWeight="600"
                fill="currentColor"
              >
                B
              </text>
            </svg>
            <span>BELONG</span>
          </Link>
        </div>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-7 text-xs uppercase tracking-[0.16em] lg:flex"
        >
          <Link href="/products" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
            Shop
          </Link>
          {navCollections.map((c) => (
            <Link
              key={c.slug}
              href={`/products?collection=${encodeURIComponent(c.slug)}`}
              className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]"
            >
              {c.title} Collection
            </Link>
          ))}
          <Link href="/about" className="py-1 text-[#f5f0e6]/85 hover:text-[#f5f0e6]">
            About
          </Link>
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            aria-label="Search products"
            aria-expanded={searchOpen}
            onClick={() => setSearchOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center text-[#f5f0e6]/85 hover:text-[#f5f0e6]"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.6" />
              <path d="M20 20L16.2 16.2" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </button>

          <Link
            href="/wishlist"
            aria-label="Wishlist"
            className="hidden h-10 w-10 items-center justify-center text-[#f5f0e6]/85 hover:text-[#f5f0e6] sm:inline-flex"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 20.5S4 15.2 4 9.5C4 6.8 6.1 4.8 8.6 4.8C10.1 4.8 11.4 5.6 12 6.8C12.6 5.6 13.9 4.8 15.4 4.8C17.9 4.8 20 6.8 20 9.5C20 15.2 12 20.5 12 20.5Z"
                stroke="currentColor"
                strokeWidth="1.6"
              />
            </svg>
          </Link>

          <Link
            href="/account"
            aria-label="Account"
            className="inline-flex h-10 w-10 items-center justify-center text-[#f5f0e6]/85 hover:text-[#f5f0e6]"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="8" r="3.6" stroke="currentColor" strokeWidth="1.6" />
              <path
                d="M5 19.5C5.9 16.3 8.7 14.5 12 14.5C15.3 14.5 18.1 16.3 19 19.5"
                stroke="currentColor"
                strokeWidth="1.6"
              />
            </svg>
          </Link>

          <button
            type="button"
            aria-label={`Open shopping bag (${itemCount} items)`}
            onClick={openDrawer}
            className="relative inline-flex h-10 items-center gap-1.5 px-2 text-xs uppercase tracking-[0.14em] text-[#f5f0e6]/90 hover:text-[#f5f0e6]"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M5 8H19L20 20H4L5 8Z" stroke="currentColor" strokeWidth="1.6" />
              <path
                d="M9 8V6C9 4.3 10.3 3 12 3C13.7 3 15 4.3 15 6V8"
                stroke="currentColor"
                strokeWidth="1.6"
              />
            </svg>
            <span className="min-w-[1.25rem] text-center font-medium">{itemCount}</span>
          </button>
        </div>
      </div>

      {searchOpen ? (
        <div className="border-t border-[#f5f0e6]/15 bg-[#0b0b0b] px-4 py-3 sm:px-6">
          <form onSubmit={handleSearchSubmit} className="mx-auto flex max-w-2xl gap-2">
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search backpacks, silhouettes, SKU..."
              aria-label="Search catalogue"
              className="w-full border border-[#f5f0e6]/25 bg-[#141414] px-3 py-2 text-sm text-[#f5f0e6] placeholder:text-[#f5f0e6]/60"
            />
            <button
              type="submit"
              className="border border-[#f5f0e6] px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#f5f0e6] hover:bg-[#f5f0e6] hover:text-[#0b0b0b]"
            >
              Search
            </button>
          </form>
        </div>
      ) : null}

      {mobileOpen ? (
        <nav
          aria-label="Mobile Primary"
          className="border-t border-[#f5f0e6]/15 bg-[#0b0b0b] px-4 py-4 lg:hidden"
        >
          <div className="flex flex-col gap-2 text-xs uppercase tracking-[0.18em]">
            <Link
              href="/products"
              onClick={() => setMobileOpen(false)}
              className="py-2 text-[#f5f0e6]/90 hover:text-[#f5f0e6]"
            >
              Shop All
            </Link>
            {navCollections.map((c) => (
              <Link
                key={c.slug}
                href={`/products?collection=${encodeURIComponent(c.slug)}`}
                onClick={() => setMobileOpen(false)}
                className="py-2 text-[#f5f0e6]/90 hover:text-[#f5f0e6]"
              >
                {c.title} Collection
              </Link>
            ))}
            <Link
              href="/about"
              onClick={() => setMobileOpen(false)}
              className="py-2 text-[#f5f0e6]/90 hover:text-[#f5f0e6]"
            >
              About
            </Link>
            <Link
              href="/wishlist"
              onClick={() => setMobileOpen(false)}
              className="py-2 text-[#f5f0e6]/90 hover:text-[#f5f0e6]"
            >
              Wishlist
            </Link>
            <Link
              href="/account"
              onClick={() => setMobileOpen(false)}
              className="py-2 text-[#f5f0e6]/90 hover:text-[#f5f0e6]"
            >
              Account
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
