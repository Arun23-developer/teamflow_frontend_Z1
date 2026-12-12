'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getStoredSession, type PublicUser } from '@/lib/api';

interface ProtectedRouteProps {
  children: (user: PublicUser) => ReactNode;
}

/**
 * Gate protected client pages behind a valid JWT session, redirecting to `/login`
 * before rendering any authenticated navigation or task controls.
 */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const router = useRouter();
  const routerRef = useRef(router);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  useEffect(() => {
    function verifySession() {
      const session = getStoredSession();
      if (!session) {
        setUser(null);
        setChecking(false);
        routerRef.current.replace('/login');
        return;
      }
      setUser(session.user);
      setChecking(false);
    }

    verifySession();

    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        verifySession();
      }
    }

    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  if (checking || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-6 dark:bg-zinc-950">
        <p role="status" className="text-sm text-zinc-500 dark:text-zinc-400">
          Checking session...
        </p>
      </div>
    );
  }

  return <>{children(user)}</>;
}
