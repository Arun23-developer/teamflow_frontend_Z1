"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { registerUnauthorizedHandler } from "@/lib/api";
import {
  clearStoredSession,
  getAuthSnapshot,
  getServerAuthSnapshot,
  getTokenExpiryMs,
  saveStoredSession,
  subscribeToAuthStore,
} from "@/lib/auth";
import type { AuthResponse, UserInfo } from "@/types/api";

interface AuthContextValue {
  user: UserInfo | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isHydrated: boolean;
  setSession: (auth: AuthResponse) => void;
  logout: (redirectTo?: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const noopSubscribe = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const session = useSyncExternalStore(
    subscribeToAuthStore,
    getAuthSnapshot,
    getServerAuthSnapshot
  );
  const isHydrated = useSyncExternalStore(
    noopSubscribe,
    getClientHydrated,
    getServerHydrated
  );

  const logout = useCallback(
    (redirectTo = "/login") => {
      clearStoredSession();
      router.replace(redirectTo);
    },
    [router]
  );

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      clearStoredSession();
      router.replace("/login?reason=expired");
    });

    return () => {
      registerUnauthorizedHandler(null);
    };
  }, [router]);

  useEffect(() => {
    if (!session) {
      return;
    }

    const expiryMs = getTokenExpiryMs(session.token);
    if (expiryMs === null) {
      clearStoredSession();
      return;
    }

    const remainingMs = expiryMs - Date.now();
    if (remainingMs <= 0) {
      clearStoredSession();
      router.replace("/login?reason=expired");
      return;
    }

    const timeoutMs = Math.min(remainingMs, 2_147_483_647);
    const timer = window.setTimeout(() => {
      clearStoredSession();
      router.replace("/login?reason=expired");
    }, timeoutMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [session, router]);

  const setSession = useCallback((auth: AuthResponse) => {
    saveStoredSession(auth);
  }, []);

  return (
    <AuthContext
      value={{
        user: session?.user ?? null,
        token: session?.token ?? null,
        isAuthenticated: session !== null,
        isAdmin: session?.user.role === "ADMIN",
        isHydrated,
        setSession,
        logout,
      }}
    >
      {children}
    </AuthContext>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
