export type UserRole = 'USER' | 'ADMIN';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'COMPLETED';

export const TASK_STATUS_OPTIONS: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'COMPLETED'];

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
};

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthResponse {
  token: string;
  tokenType: string;
  user: PublicUser;
}

export interface TaskItem {
  id: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  dueDate: string | null;
  ownerId: number | null;
  ownerName: string | null;
  ownerEmail: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskPayload {
  title: string;
  description?: string | null;
  status?: TaskStatus;
  dueDate?: string | null;
}

export interface TaskPatchPayload {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  dueDate?: string | null;
}

export interface StoredSession {
  token: string;
  user: PublicUser;
}

const TOKEN_STORAGE_KEY = 'teamflow_jwt_token';
const USER_STORAGE_KEY = 'teamflow_auth_user';

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  return configured ? configured.replace(/\/+$/, '') : '/api';
}

export function getStoredSession(): StoredSession | null {
  if (typeof window === 'undefined') return null;
  const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
  const rawUser = window.localStorage.getItem(USER_STORAGE_KEY);
  if (!token || !rawUser) return null;

  try {
    const user = JSON.parse(rawUser) as PublicUser;
    if (!user || typeof user.email !== 'string') return null;
    return { token, user };
  } catch {
    clearStoredSession();
    return null;
  }
}

export function saveStoredSession(auth: AuthResponse): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TOKEN_STORAGE_KEY, auth.token);
  window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(auth.user));
}

export function clearStoredSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(USER_STORAGE_KEY);
}

export function getTodayLocalIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isTaskOverdue(dueDate: string | null, status: TaskStatus): boolean {
  if (!dueDate || status === 'COMPLETED') return false;
  return dueDate < getTodayLocalIsoDate();
}

export function isTaskDueToday(dueDate: string | null, status: TaskStatus): boolean {
  if (!dueDate || status === 'COMPLETED') return false;
  return dueDate === getTodayLocalIsoDate();
}

export function formatDueDate(dueDate: string | null): string {
  if (!dueDate) return 'No due date';
  const [year, month, day] = dueDate.split('-').map(Number);
  if (!year || !month || !day) return dueDate;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors?: Record<string, string>;

  constructor(status: number, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export function isUnauthorizedError(err: unknown): err is ApiError {
  return err instanceof ApiError && err.status === 401;
}

export function isForbiddenError(err: unknown): err is ApiError {
  return err instanceof ApiError && err.status === 403;
}

export function formatErrorMessage(err: unknown, fallback: string): string {
  if (isForbiddenError(err)) {
    return err instanceof ApiError && !/^access denied/i.test(err.message)
      ? `Access denied: ${err.message}`
      : (err as Error).message;
  }
  return err instanceof Error ? err.message : fallback;
}

export function logoutUser(): void {
  clearStoredSession();
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const session = getStoredSession();
  if (session?.token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${session.token}`);
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${getApiBaseUrl()}${normalizedPath}`;

  let response: Response;
  try {
    response = await fetch(url, {
      cache: 'no-store',
      ...init,
      headers,
    });
  } catch {
    throw new Error('Network error: Unable to reach the server. Please check your connection and try again.');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    if (response.status === 401 && !normalizedPath.startsWith('/auth/')) {
      clearStoredSession();
    }

    const fieldErrors =
      typeof payload.fieldErrors === 'object' && payload.fieldErrors !== null
        ? (payload.fieldErrors as Record<string, string>)
        : undefined;

    const serverMessage =
      typeof payload.message === 'string' && payload.message.trim()
        ? payload.message
        : typeof payload.error === 'string' && payload.error.trim()
          ? payload.error
          : null;

    const message =
      serverMessage ??
      (response.status === 401
        ? 'Your session has expired. Please sign in again.'
        : `Request failed with status ${response.status}`);

    throw new ApiError(response.status, message, fieldErrors);
  }

  return payload as T;
}

export async function loginAccount(email: string, password: string): Promise<AuthResponse> {
  const auth = await apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  saveStoredSession(auth);
  return auth;
}

export async function registerAccount(
  name: string,
  email: string,
  password: string
): Promise<AuthResponse> {
  const auth = await apiRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
  saveStoredSession(auth);
  return auth;
}

export async function fetchTasks(params?: {
  status?: TaskStatus | '';
  search?: string;
}): Promise<TaskItem[]> {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.search?.trim()) query.set('search', params.search.trim());
  const qs = query.toString();
  return apiRequest<TaskItem[]>(qs ? `/tasks?${qs}` : '/tasks');
}

export async function createTask(payload: TaskPayload): Promise<TaskItem> {
  return apiRequest<TaskItem>('/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateTask(id: number, payload: TaskPayload): Promise<TaskItem> {
  return apiRequest<TaskItem>(`/tasks/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function patchTask(id: number, payload: TaskPatchPayload): Promise<TaskItem> {
  return apiRequest<TaskItem>(`/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteTask(id: number): Promise<void> {
  return apiRequest<void>(`/tasks/${id}`, {
    method: 'DELETE',
  });
}
