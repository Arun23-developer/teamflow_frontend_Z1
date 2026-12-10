import { getValidToken } from "@/lib/auth";
import type {
  AuthResponse,
  ErrorResponse,
  LoginRequest,
  RegisterRequest,
  TaskPatchRequest,
  TaskRequest,
  TaskResponse,
  TaskStatus,
} from "@/types/api";

const DEFAULT_API_URL = "http://localhost:8080";

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  const base = configured && configured.length > 0 ? configured : DEFAULT_API_URL;
  return base.replace(/\/+$/, "");
}

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors?: Record<string, string>;
  readonly path?: string;

  constructor(
    status: number,
    message: string,
    fieldErrors?: Record<string, string>,
    path?: string
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.path = path;
  }
}

type UnauthorizedListener = () => void;

let unauthorizedListener: UnauthorizedListener | null = null;

export function registerUnauthorizedHandler(listener: UnauthorizedListener | null): void {
  unauthorizedListener = listener;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  authenticated?: boolean;
}

async function requestJson<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, authenticated = true } = options;
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (authenticated) {
    const token = getValidToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      `Unable to reach the TeamFlow API server at ${getApiBaseUrl()}. Make sure the backend is running.`
    );
  }

  if (!response.ok) {
    let errorPayload: Partial<ErrorResponse> | null = null;
    try {
      const contentType = response.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        errorPayload = (await response.json()) as Partial<ErrorResponse>;
      }
    } catch {
      errorPayload = null;
    }

    if (response.status === 401 && authenticated) {
      unauthorizedListener?.();
    }

    const message =
      errorPayload?.message && errorPayload.message.trim().length > 0
        ? errorPayload.message
        : response.statusText || `Request failed with status ${response.status}`;

    throw new ApiError(
      response.status,
      message,
      errorPayload?.fieldErrors,
      errorPayload?.path
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }

  return JSON.parse(text) as T;
}

export async function loginApi(payload: LoginRequest): Promise<AuthResponse> {
  return requestJson<AuthResponse>("/auth/login", {
    method: "POST",
    body: payload,
    authenticated: false,
  });
}

export async function registerApi(payload: RegisterRequest): Promise<AuthResponse> {
  return requestJson<AuthResponse>("/auth/register", {
    method: "POST",
    body: payload,
    authenticated: false,
  });
}

export interface TaskFilterParams {
  status?: TaskStatus | "";
  search?: string;
}

export async function fetchTasksApi(params?: TaskFilterParams): Promise<TaskResponse[]> {
  const query = new URLSearchParams();
  if (params?.status) {
    query.set("status", params.status);
  }
  if (params?.search && params.search.trim().length > 0) {
    query.set("search", params.search.trim());
  }

  const qs = query.toString();
  return requestJson<TaskResponse[]>(qs ? `/tasks?${qs}` : "/tasks");
}

export async function fetchTaskByIdApi(id: number): Promise<TaskResponse> {
  return requestJson<TaskResponse>(`/tasks/${id}`);
}

export async function createTaskApi(payload: TaskRequest): Promise<TaskResponse> {
  return requestJson<TaskResponse>("/tasks", {
    method: "POST",
    body: payload,
  });
}

export async function updateTaskApi(id: number, payload: TaskRequest): Promise<TaskResponse> {
  return requestJson<TaskResponse>(`/tasks/${id}`, {
    method: "PUT",
    body: payload,
  });
}

export async function patchTaskApi(
  id: number,
  payload: TaskPatchRequest
): Promise<TaskResponse> {
  return requestJson<TaskResponse>(`/tasks/${id}`, {
    method: "PATCH",
    body: payload,
  });
}

export async function updateTaskStatusApi(
  id: number,
  status: TaskStatus
): Promise<TaskResponse> {
  return requestJson<TaskResponse>(`/tasks/${id}/status`, {
    method: "PATCH",
    body: { status },
  });
}

export async function deleteTaskApi(id: number): Promise<void> {
  return requestJson<void>(`/tasks/${id}`, {
    method: "DELETE",
  });
}
