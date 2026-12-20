import Link from 'next/link';
import type { ReactNode } from 'react';

const NAV_ITEMS = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/products', label: 'Products & Media' },
  { href: '/admin/orders', label: 'Orders' },
  { href: '/admin/reviews', label: 'Reviews' },
  { href: '/admin/outbox', label: 'Outbox Jobs' },
  { href: '/admin/audit-logs', label: 'Audit Logs' },
];

export function AdminRestrictedState() {
  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center bg-[#0b0b0b] p-6 text-center text-[#f5f0e6]"
    >
      <p className="text-xs uppercase tracking-[0.24em] text-[#b5afa4]">BELONG Admin</p>
      <h1 className="mt-2 text-2xl font-medium uppercase tracking-[0.14em]">
        Admin Access Restricted
      </h1>
      <p className="mt-3 max-w-md text-sm text-[#f5f0e6]/70">
        A verified administrator session with multi-factor authentication (aal2) is required.
      </p>
      <Link
        href="/login?next=/admin"
        className="mt-6 border border-[#f5f0e6] px-6 py-3 text-xs uppercase tracking-[0.18em] text-[#f5f0e6] hover:bg-[#f5f0e6] hover:text-[#0b0b0b]"
      >
        Sign In
      </Link>
    </main>
  );
}

export function AdminShell({
  activePath,
  title,
  subtitle,
  actions,
  children,
}: {
  activePath: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#0b0b0b] text-[#f5f0e6]">
      <header className="border-b border-[#f5f0e6]/15 bg-[#0b0b0b]/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/admin"
              className="text-sm font-medium tracking-[0.24em] text-[#f5f0e6] no-underline"
            >
              BELONG <span className="text-[#b5afa4]">ADMIN</span>
            </Link>
            <nav
              aria-label="Admin navigation"
              className="flex flex-wrap items-center gap-4 text-xs"
            >
              {NAV_ITEMS.map((item) => {
                const isActive =
                  item.href === '/admin'
                    ? activePath === '/admin'
                    : activePath.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`uppercase tracking-[0.14em] transition ${
                      isActive
                        ? 'text-[#f5f0e6] underline underline-offset-8'
                        : 'text-[#b5afa4] hover:text-[#f5f0e6]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <Link
            href="/"
            className="text-xs uppercase tracking-[0.16em] text-[#b5afa4] hover:text-[#f5f0e6]"
          >
            Storefront ↗
          </Link>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#f5f0e6]/15 pb-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-light uppercase tracking-wide">{title}</h1>
            {subtitle ? <p className="mt-1 text-xs text-[#b5afa4]">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>

        <div className="mt-6">{children}</div>
      </main>
    </div>
  );
}
