'use client';

import { useRouter } from 'next/navigation';

interface BackButtonProps {
  fallbackHref?: string;
  label?: string;
}

export function BackButton({ fallbackHref = '/', label = 'Back' }: BackButtonProps) {
  const router = useRouter();

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(fallbackHref);
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label={label}
      className="mb-5 inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-[#57524b] transition hover:text-[#111111]"
    >
      <span aria-hidden="true">←</span> {label}
    </button>
  );
}
