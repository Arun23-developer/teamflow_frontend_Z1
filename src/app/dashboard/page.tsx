"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { BrandLogo } from "@/components/brand-logo";
import { DeleteConfirmModal } from "@/components/delete-confirm-modal";
import { StatusSelect } from "@/components/status-badge";
import { TaskDetailModal } from "@/components/task-detail-modal";
import { TaskModal } from "@/components/task-modal";
import {
  ApiError,
  deleteTaskApi,
  fetchTaskByIdApi,
  fetchTasksApi,
  updateTaskStatusApi,
} from "@/lib/api";
import {
  computeTaskCounts,
  formatDueDate,
  getDueDateState,
  TASK_STATUSES,
  TASK_STATUS_META,
  type TaskCounts,
} from "@/lib/tasks";
import type { TaskResponse, TaskStatus } from "@/types/api";

type ViewMode = "list" | "board";

interface OwnerOption {
  id: number;
  name: string;
  email: string;
}

const EMPTY_COUNTS: TaskCounts = {
  total: 0,
  todo: 0,
  inProgress: 0,
  completed: 0,
  overdue: 0,
};

export default function DashboardPage() {
  const router = useRouter();
  const { user, isAuthenticated, isAdmin, isHydrated, logout } = useAuth();

  const [tasks, setTasks] = useState<TaskResponse[]>([]);
  const [baselineCounts, setBaselineCounts] = useState<TaskCounts>(EMPTY_COUNTS);
  const [ownerOptions, setOwnerOptions] = useState<OwnerOption[]>([]);

  const [statusFilter, setStatusFilter] = useState<TaskStatus | "">("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [ownerFilter, setOwnerFilter] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<ViewMode>("list");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingTaskIds, setUpdatingTaskIds] = useState<Record<number, boolean>>({});
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskResponse | null>(null);
  const [detailTask, setDetailTask] = useState<TaskResponse | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaskResponse | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const feedbackTimerRef = useRef<number | null>(null);

  const showFeedback = useCallback(
    (type: "success" | "error", text: string) => {
      setFeedback({ type, text });
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      feedbackTimerRef.current = window.setTimeout(() => {
        setFeedback(null);
      }, 4000);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isHydrated && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isHydrated, isAuthenticated, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const applyBaselineSnapshot = useCallback((allAccessibleTasks: TaskResponse[]) => {
    setBaselineCounts(computeTaskCounts(allAccessibleTasks));

    const uniqueOwners = new Map<number, OwnerOption>();
    for (const item of allAccessibleTasks) {
      if (item.ownerId !== null && item.ownerName) {
        uniqueOwners.set(item.ownerId, {
          id: item.ownerId,
          name: item.ownerName,
          email: item.ownerEmail ?? "",
        });
      }
    }
    setOwnerOptions(
      Array.from(uniqueOwners.values()).sort((a, b) =>
        a.name.localeCompare(b.name)
      )
    );
  }, []);

  const loadTasks = useCallback(
    async (options?: {
      status?: TaskStatus | "";
      search?: string;
      silent?: boolean;
    }) => {
      const targetStatus = options?.status ?? statusFilter;
      const targetSearch = options?.search ?? debouncedSearch;

      if (!options?.silent) {
        setRefreshing(true);
      }

      try {
        const isUnfiltered = !targetStatus && !targetSearch;
        const [filteredTasks, fullTasks] = isUnfiltered
          ? [await fetchTasksApi(), null]
          : await Promise.all([
              fetchTasksApi({ status: targetStatus, search: targetSearch }),
              fetchTasksApi(),
            ]);

        setTasks(filteredTasks);
        applyBaselineSnapshot(fullTasks ?? filteredTasks);
        setFetchError(null);
      } catch (error) {
        const message =
          error instanceof ApiError
            ? error.message
            : "Failed to load tasks from the server.";
        setFetchError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [statusFilter, debouncedSearch, applyBaselineSnapshot]
  );

  useEffect(() => {
    if (!isHydrated || !isAuthenticated) {
      return;
    }

    let cancelled = false;

    async function syncOnFilterChange() {
      try {
        const isUnfiltered = !statusFilter && !debouncedSearch;
        const [filteredTasks, fullTasks] = isUnfiltered
          ? [await fetchTasksApi(), null]
          : await Promise.all([
              fetchTasksApi({ status: statusFilter, search: debouncedSearch }),
              fetchTasksApi(),
            ]);

        if (cancelled) return;
        setTasks(filteredTasks);
        applyBaselineSnapshot(fullTasks ?? filteredTasks);
        setFetchError(null);
      } catch (error) {
        if (cancelled) return;
        const message =
          error instanceof ApiError
            ? error.message
            : "Failed to load tasks from the server.";
        setFetchError(message);
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    void syncOnFilterChange();

    return () => {
      cancelled = true;
    };
  }, [
    isHydrated,
    isAuthenticated,
    statusFilter,
    debouncedSearch,
    applyBaselineSnapshot,
  ]);

  const visibleTasks = useMemo(() => {
    if (!isAdmin || ownerFilter === "ALL") {
      return tasks;
    }
    const targetOwnerId = Number(ownerFilter);
    return tasks.filter((item) => item.ownerId === targetOwnerId);
  }, [tasks, isAdmin, ownerFilter]);

  const tasksByStatus = useMemo(() => {
    const grouped: Record<TaskStatus, TaskResponse[]> = {
      TODO: [],
      IN_PROGRESS: [],
      COMPLETED: [],
    };
    for (const task of visibleTasks) {
      grouped[task.status].push(task);
    }
    return grouped;
  }, [visibleTasks]);

  const hasActiveFilters =
    statusFilter !== "" ||
    debouncedSearch !== "" ||
    (isAdmin && ownerFilter !== "ALL");

  async function handleStatusChange(task: TaskResponse, nextStatus: TaskStatus) {
    if (task.status === nextStatus) {
      return;
    }

    const previousStatus = task.status;
    setUpdatingTaskIds((prev) => ({ ...prev, [task.id]: true }));

    setTasks((prev) =>
      prev.map((item) =>
        item.id === task.id ? { ...item, status: nextStatus } : item
      )
    );
    if (detailTask?.id === task.id) {
      setDetailTask((prev) =>
        prev ? { ...prev, status: nextStatus } : prev
      );
    }

    try {
      const updated = await updateTaskStatusApi(task.id, nextStatus);
      setTasks((prev) => {
        const nextList = prev.map((item) =>
          item.id === task.id ? updated : item
        );
        if (statusFilter && updated.status !== statusFilter) {
          return nextList.filter((item) => item.id !== task.id);
        }
        return nextList;
      });
      if (detailTask?.id === task.id) {
        setDetailTask(updated);
      }
      await loadTasks({ silent: true });
      showFeedback(
        "success",
        `Updated "${updated.title}" to ${TASK_STATUS_META[updated.status].label}.`
      );
    } catch (error) {
      setTasks((prev) =>
        prev.map((item) =>
          item.id === task.id ? { ...item, status: previousStatus } : item
        )
      );
      if (detailTask?.id === task.id) {
        setDetailTask((prev) =>
          prev ? { ...prev, status: previousStatus } : prev
        );
      }
      showFeedback(
        "error",
        error instanceof ApiError
          ? error.message
          : "Could not update task status."
      );
    } finally {
      setUpdatingTaskIds((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
    }
  }

  async function handleOpenDetail(task: TaskResponse) {
    setDetailTask(task);
    try {
      const fresh = await fetchTaskByIdApi(task.id);
      setDetailTask((current) =>
        current?.id === fresh.id ? fresh : current
      );
    } catch {
      // Keep optimistic preview if background refresh fails
    }
  }

  function handleOpenCreate() {
    setEditingTask(null);
    setTaskModalOpen(true);
  }

  function handleOpenEdit(task: TaskResponse) {
    setDetailTask(null);
    setEditingTask(task);
    setTaskModalOpen(true);
  }

  async function handleTaskSaved(
    savedTask: TaskResponse,
    mode: "create" | "edit"
  ) {
    setTaskModalOpen(false);
    setEditingTask(null);
    await loadTasks({ silent: true });
    showFeedback(
      "success",
      mode === "create"
        ? `Created "${savedTask.title}".`
        : `Saved changes to "${savedTask.title}".`
    );
  }

  function handleRequestDelete(task: TaskResponse) {
    setDetailTask(null);
    setDeleteError(null);
    setDeletingTask(task);
  }

  async function handleConfirmDelete() {
    if (!deletingTask) return;
    const target = deletingTask;
    setDeleteLoading(true);
    setDeleteError(null);

    try {
      await deleteTaskApi(target.id);
      setDeletingTask(null);
      await loadTasks({ silent: true });
      showFeedback("success", `Deleted "${target.title}".`);
    } catch (error) {
      setDeleteError(
        error instanceof ApiError
          ? error.message
          : "Unable to delete task. Please try again."
      );
    } finally {
      setDeleteLoading(false);
    }
  }

  function handleClearFilters() {
    setStatusFilter("");
    setSearchInput("");
    setDebouncedSearch("");
    setOwnerFilter("ALL");
  }

  if (!isHydrated || !isAuthenticated || !user) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 dark:bg-slate-950">
        <div className="mx-auto max-w-7xl animate-pulse space-y-6">
          <div className="h-14 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-slate-950">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo href="/dashboard" />
            <span
              className={`hidden rounded-full px-2.5 py-0.5 text-xs font-medium sm:inline-flex ${
                isAdmin
                  ? "bg-purple-50 text-purple-700 ring-1 ring-inset ring-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:ring-purple-500/30"
                  : "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30"
              }`}
            >
              {isAdmin ? "Admin · All Workspace Tasks" : "Member · My Tasks"}
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => void loadTasks()}
              disabled={refreshing}
              title="Refresh tasks"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <svg
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                <path d="M21 3v5h-5" />
              </svg>
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
                {user.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="hidden text-left leading-tight md:block">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {user.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {user.email}
                </p>
              </div>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                  isAdmin
                    ? "bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300"
                    : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {user.role}
              </span>
            </div>

            <button
              type="button"
              onClick={() => logout("/login")}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {isAdmin ? "Workspace Tasks" : "My Tasks"}
            </h1>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              {isAdmin
                ? "Viewing tasks across all registered workspace accounts."
                : "Create, prioritize, and update the status of your assigned tasks."}
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M10.75 4.75a.75.75 0 00-1.5 0v4.5h-4.5a.75.75 0 000 1.5h4.5v4.5a.75.75 0 001.5 0v-4.5h4.5a.75.75 0 000-1.5h-4.5v-4.5z" />
            </svg>
            New Task
          </button>
        </div>

        <section
          aria-label="Task summary"
          className="grid grid-cols-2 gap-3.5 lg:grid-cols-4"
        >
          <SummaryCard
            label="Total Tasks"
            value={baselineCounts.total}
            hint={
              baselineCounts.overdue > 0
                ? `${baselineCounts.overdue} overdue`
                : "All caught up"
            }
            hintTone={baselineCounts.overdue > 0 ? "danger" : "neutral"}
          />
          <SummaryCard
            label="To Do"
            value={baselineCounts.todo}
            hint="Queued work"
            hintTone="neutral"
          />
          <SummaryCard
            label="In Progress"
            value={baselineCounts.inProgress}
            hint="Active focus"
            hintTone="warning"
          />
          <SummaryCard
            label="Completed"
            value={baselineCounts.completed}
            hint={
              baselineCounts.total > 0
                ? `${Math.round(
                    (baselineCounts.completed / baselineCounts.total) * 100
                  )}% completion`
                : "0% completion"
            }
            hintTone="success"
          />
        </section>

        {feedback && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-semibold opacity-75 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {fetchError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            <span>{fetchError}</span>
            <button
              type="button"
              onClick={() => void loadTasks()}
              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500"
            >
              Retry
            </button>
          </div>
        )}

        <section
          aria-label="Filters and view controls"
          className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 lg:max-w-md">
              <svg
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z"
                  clipRule="evenodd"
                />
              </svg>
              <input
                type="search"
                aria-label="Search tasks"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search title or description..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-10 text-sm text-slate-900 transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-950"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchInput("");
                    setDebouncedSearch("");
                  }}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path
                      fillRule="evenodd"
                      d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && ownerOptions.length > 0 && (
                <select
                  aria-label="Filter by task owner"
                  value={ownerFilter}
                  onChange={(event) => setOwnerFilter(event.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="ALL">All members ({ownerOptions.length})</option>
                  {ownerOptions.map((owner) => (
                    <option key={owner.id} value={String(owner.id)}>
                      {owner.name} ({owner.email})
                    </option>
                  ))}
                </select>
              )}

              <div
                className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-950"
                role="group"
                aria-label="View mode"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    viewMode === "list"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("board")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    viewMode === "board"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  Board
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Status filter">
              <button
                type="button"
                onClick={() => setStatusFilter("")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === ""
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                All ({baselineCounts.total})
              </button>
              {TASK_STATUSES.map((statusOption) => {
                const count =
                  statusOption === "TODO"
                    ? baselineCounts.todo
                    : statusOption === "IN_PROGRESS"
                    ? baselineCounts.inProgress
                    : baselineCounts.completed;

                return (
                  <button
                    key={statusOption}
                    type="button"
                    onClick={() => setStatusFilter(statusOption)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      statusFilter === statusOption
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    {TASK_STATUS_META[statusOption].label} ({count})
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
              >
                Clear filters
              </button>
            )}
          </div>
        </section>

        {loading ? (
          <div className="space-y-3">
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
              <svg
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 11l3 3L22 4" />
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              </svg>
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
              {hasActiveFilters
                ? "No tasks match your filters"
                : "No tasks yet"}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
              {hasActiveFilters
                ? "Try adjusting your search query, status filter, or selected team member."
                : "Create a task to track work items, due dates, and workflow progress."}
            </p>
            <div className="mt-5 flex items-center gap-3">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Clear filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
                >
                  Create your first task
                </button>
              )}
            </div>
          </div>
        ) : viewMode === "list" ? (
          <section
            aria-label="Task list"
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="hidden grid-cols-12 gap-4 border-b border-slate-200 bg-slate-50/80 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 md:grid dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <div className={isAdmin ? "col-span-5" : "col-span-6"}>Task</div>
              <div className="col-span-2">Status</div>
              <div className="col-span-2">Due Date</div>
              {isAdmin && <div className="col-span-1">Owner</div>}
              <div className="col-span-2 text-right">Actions</div>
            </div>

            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleTasks.map((task) => {
                const dueState = getDueDateState(task.dueDate, task.status);
                const isUpdating = Boolean(updatingTaskIds[task.id]);

                return (
                  <li
                    key={task.id}
                    className="grid grid-cols-1 items-center gap-3 px-5 py-4 transition hover:bg-slate-50/80 md:grid-cols-12 md:gap-4 dark:hover:bg-slate-800/40"
                  >
                    <div className={isAdmin ? "md:col-span-5" : "md:col-span-6"}>
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          #{task.id}
                        </span>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => void handleOpenDetail(task)}
                            className="text-left text-sm font-semibold text-slate-900 transition hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                          >
                            {task.title}
                          </button>
                          {task.description && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                              {task.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="md:col-span-2">
                      <StatusSelect
                        value={task.status}
                        disabled={isUpdating}
                        onChange={(nextStatus) =>
                          void handleStatusChange(task, nextStatus)
                        }
                        ariaLabel={`Status for ${task.title}`}
                      />
                    </div>

                    <div className="flex items-center gap-2 text-xs md:col-span-2">
                      <span
                        className={`font-medium tabular-nums ${
                          dueState === "overdue"
                            ? "text-rose-600 dark:text-rose-400"
                            : dueState === "today"
                            ? "text-indigo-600 dark:text-indigo-400"
                            : "text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {formatDueDate(task.dueDate)}
                      </span>
                      {dueState === "overdue" && (
                        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                          Overdue
                        </span>
                      )}
                      {dueState === "today" && (
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                          Today
                        </span>
                      )}
                    </div>

                    {isAdmin && (
                      <div className="md:col-span-1">
                        <span
                          title={task.ownerEmail ?? undefined}
                          className="inline-block max-w-full truncate rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {task.ownerName ?? "User"}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-1.5 md:col-span-2">
                      <button
                        type="button"
                        onClick={() => void handleOpenDetail(task)}
                        className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(task)}
                        className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/15"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestDelete(task)}
                        className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : (
          <section
            aria-label="Kanban board"
            className="grid grid-cols-1 gap-4 lg:grid-cols-3"
          >
            {TASK_STATUSES.map((columnStatus) => {
              const columnMeta = TASK_STATUS_META[columnStatus];
              const columnTasks = tasksByStatus[columnStatus];

              return (
                <div
                  key={columnStatus}
                  className={`flex flex-col rounded-2xl border border-t-4 border-slate-200 bg-slate-100/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70 ${columnMeta.columnAccentClass}`}
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${columnMeta.dotClass}`}
                      />
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {columnMeta.label}
                      </h2>
                    </div>
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 shadow-2xs tabular-nums dark:bg-slate-800 dark:text-slate-300">
                      {columnTasks.length}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {columnTasks.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
                        No {columnMeta.label.toLowerCase()} tasks
                      </div>
                    ) : (
                      columnTasks.map((task) => {
                        const dueState = getDueDateState(
                          task.dueDate,
                          task.status
                        );
                        const isUpdating = Boolean(updatingTaskIds[task.id]);

                        return (
                          <article
                            key={task.id}
                            className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-mono text-[11px] font-medium text-slate-400">
                                TF-{task.id}
                              </span>
                              <StatusSelect
                                value={task.status}
                                disabled={isUpdating}
                                onChange={(nextStatus) =>
                                  void handleStatusChange(task, nextStatus)
                                }
                                ariaLabel={`Move ${task.title}`}
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() => void handleOpenDetail(task)}
                              className="mt-2 block text-left text-sm font-semibold text-slate-900 transition hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                            >
                              {task.title}
                            </button>

                            {task.description && (
                              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                {task.description}
                              </p>
                            )}

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                              <span
                                className={`font-medium tabular-nums ${
                                  dueState === "overdue"
                                    ? "text-rose-600 dark:text-rose-400"
                                    : dueState === "today"
                                    ? "text-indigo-600 dark:text-indigo-400"
                                    : "text-slate-500 dark:text-slate-400"
                                }`}
                              >
                                {formatDueDate(task.dueDate)}
                              </span>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(task)}
                                  className="rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/15"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRequestDelete(task)}
                                  className="rounded-md px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>

                            {isAdmin && task.ownerName && (
                              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                                Owner:{" "}
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  {task.ownerName}
                                </span>
                              </p>
                            )}
                          </article>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </main>

      <TaskModal
        isOpen={taskModalOpen}
        task={editingTask}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        onSaved={(savedTask, mode) => void handleTaskSaved(savedTask, mode)}
      />

      <TaskDetailModal
        task={detailTask}
        statusUpdating={
          detailTask ? Boolean(updatingTaskIds[detailTask.id]) : false
        }
        onClose={() => setDetailTask(null)}
        onStatusChange={(task, nextStatus) =>
          void handleStatusChange(task, nextStatus)
        }
        onEdit={handleOpenEdit}
        onDelete={handleRequestDelete}
      />

      <DeleteConfirmModal
        task={deletingTask}
        deleting={deleteLoading}
        errorMessage={deleteError}
        onCancel={() => {
          if (!deleteLoading) {
            setDeletingTask(null);
            setDeleteError(null);
          }
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

interface SummaryCardProps {
  label: string;
  value: number;
  hint: string;
  hintTone: "neutral" | "warning" | "success" | "danger";
}

function SummaryCard({ label, value, hint, hintTone }: SummaryCardProps) {
  const hintClass =
    hintTone === "danger"
      ? "text-rose-600 dark:text-rose-400"
      : hintTone === "warning"
      ? "text-amber-600 dark:text-amber-400"
      : hintTone === "success"
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-slate-500 dark:text-slate-400";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
        {value}
      </p>
      <p className={`mt-1 text-xs font-medium ${hintClass}`}>{hint}</p>
    </div>
  );
}
