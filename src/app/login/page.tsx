'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { StorefrontFooter } from '@/components/StorefrontFooter';
import { StorefrontHeader } from '@/components/StorefrontHeader';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';

function getSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
    return '/account';
  }
  return raw;
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) {
        setError(authError.message);
        return;
      }
      const nextParam =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('next')
          : null;
      router.push(getSafeNextPath(nextParam));
      router.refresh();
    } catch {
      setError('Authentication is not configured in this environment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f3ede3] text-[#111111]">
      <StorefrontHeader />
      <main id="main-content" className="mx-auto max-w-md px-4 py-16 sm:px-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[#57524b]">Account</p>
        <h1 className="mt-1 text-3xl font-medium uppercase tracking-tight">Sign In</h1>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-8 space-y-4">
          {error ? (
            <p
              role="alert"
              className="border border-[#b42318]/30 bg-[#b42318]/10 p-3 text-xs text-[#b42318]"
            >
              {error}
            </p>
          ) : null}

          <div>
            <label htmlFor="login-email" className="block text-xs uppercase tracking-[0.16em]">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full border border-[#111111]/25 bg-white/75 px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs uppercase tracking-[0.16em]">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full border border-[#111111]/25 bg-white/75 px-3 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#111111] px-5 py-3.5 text-xs font-medium uppercase tracking-[0.18em] text-[#f5f0e6] disabled:opacity-50"
          >
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-xs text-[#57524b]">
          New to BELONG?{' '}
          <Link href="/signup" className="font-medium text-[#111111] underline underline-offset-4">
            Create an account
          </Link>
        </p>
      </main>
      <StorefrontFooter />
    </div>
  );
}
