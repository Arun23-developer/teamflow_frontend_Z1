'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { logoutUser, type PublicUser } from '@/lib/api';

interface AppShellProps {
  user: PublicUser | null;
  children: ReactNode;
}

/** Shared top navigation bar and page container for authenticated TeamFlow routes. */
export function AppShell({ user, children }: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);

  function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    logoutUser();
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-white"
            >
              TeamFlow
            </Link>
            <nav className="flex items-center gap-4 text-sm text-zinc-600 dark:text-zinc-400">
              <Link
                href="/dashboard"
                className={`transition-colors hover:text-zinc-950 dark:hover:text-white ${
                  pathname === '/dashboard' ? 'font-medium text-indigo-600 dark:text-indigo-400' : ''
                }`}
              >
                Tasks
              </Link>
              {user && (
                <Link
                  href="/profile"
                  className={`transition-colors hover:text-zinc-950 dark:hover:text-white ${
                    pathname === '/profile' ? 'font-medium text-indigo-600 dark:text-indigo-400' : ''
                  }`}
                >
                  Profile
                </Link>
              )}
            </nav>
          </div>
          {user && (
            <div className="flex items-center gap-3 sm:gap-4">
              <Link
                href="/profile"
                className="flex items-center gap-2 text-sm text-zinc-600 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
              >
                <span>
                  {user.name} <span className="hidden sm:inline">({user.email})</span>
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                    user.role === 'ADMIN'
                      ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                      : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {user.role}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {signingOut ? 'Signing out...' : 'Sign out'}
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
