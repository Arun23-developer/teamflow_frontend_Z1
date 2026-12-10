import type { AuthResponse, Role, UserInfo } from "@/types/api";

export const AUTH_STORAGE_KEY = "teamflow_auth_session";
const AUTH_CHANGE_EVENT = "teamflow-auth-changed";

export interface StoredSession {
  token: string;
  user: UserInfo;
}

interface JwtPayload {
  sub?: string;
  userId?: number;
  role?: Role;
  name?: string;
  exp?: number;
}

let cachedRaw: string | null | undefined;
let cachedSession: StoredSession | null = null;

export function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) {
      return null;
    }

    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as JwtPayload;
  } catch {
    return null;
  }
}

export function getTokenExpiryMs(token: string): number | null {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") {
    return null;
  }
  return payload.exp * 1000;
}

export function isTokenExpired(token: string): boolean {
  const expiryMs = getTokenExpiryMs(token);
  if (expiryMs === null) {
    return true;
  }
  return expiryMs <= Date.now();
}

function normalizeSession(raw: unknown): StoredSession | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const candidate = raw as Partial<StoredSession>;
  if (typeof candidate.token !== "string" || !candidate.token.trim()) {
    return null;
  }

  if (isTokenExpired(candidate.token)) {
    return null;
  }

  if (
    candidate.user &&
    typeof candidate.user.id === "number" &&
    typeof candidate.user.email === "string" &&
    typeof candidate.user.name === "string" &&
    (candidate.user.role === "USER" || candidate.user.role === "ADMIN")
  ) {
    return {
      token: candidate.token,
      user: candidate.user,
    };
  }

  // Fall back to JWT claims if persisted user metadata was partial
  const claims = decodeJwtPayload(candidate.token);
  if (
    claims &&
    typeof claims.userId === "number" &&
    typeof claims.sub === "string" &&
    typeof claims.name === "string" &&
    (claims.role === "USER" || claims.role === "ADMIN")
  ) {
    return {
      token: candidate.token,
      user: {
        id: claims.userId,
        email: claims.sub,
        name: claims.name,
        role: claims.role,
      },
    };
  }

  return null;
}

export function getAuthSnapshot(): StoredSession | null {
  if (typeof window === "undefined") {
    return null;
  }

  const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
  if (raw === cachedRaw) {
    return cachedSession;
  }

  cachedRaw = raw;
  if (!raw) {
    cachedSession = null;
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    const normalized = normalizeSession(parsed);
    if (!normalized) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      cachedRaw = null;
      cachedSession = null;
      return null;
    }
    cachedSession = normalized;
    return cachedSession;
  } catch {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    cachedRaw = null;
    cachedSession = null;
    return null;
  }
}

export function getServerAuthSnapshot(): StoredSession | null {
  return null;
}

export function subscribeToAuthStore(listener: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === AUTH_STORAGE_KEY) {
      listener();
    }
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(AUTH_CHANGE_EVENT, listener);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(AUTH_CHANGE_EVENT, listener);
  };
}

export function saveStoredSession(auth: AuthResponse): StoredSession {
  const session: StoredSession = {
    token: auth.token,
    user: auth.user,
  };

  if (typeof window !== "undefined") {
    const serialized = JSON.stringify(session);
    window.localStorage.setItem(AUTH_STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSession = session;
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }

  return session;
}

export function clearStoredSession(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    cachedRaw = null;
    cachedSession = null;
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

export function getValidToken(): string | null {
  const session = getAuthSnapshot();
  if (!session) {
    return null;
  }
  if (isTokenExpired(session.token)) {
    clearStoredSession();
    return null;
  }
  return session.token;
}
