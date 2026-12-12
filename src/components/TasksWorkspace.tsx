'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { TaskModal } from '@/components/TaskModal';
import {
  ApiError,
  createTask,
  deleteTask,
  fetchTasks,
  formatDueDate,
  formatErrorMessage,
  isTaskDueToday,
  isTaskOverdue,
  isUnauthorizedError,
  patchTask,
  TASK_STATUS_LABEL,
  TASK_STATUS_OPTIONS,
  updateTask,
  type PublicUser,
  type TaskItem,
  type TaskPayload,
  type TaskStatus,
} from '@/lib/api';

type SortOption = 'createdAt:desc' | 'dueDate:asc' | 'title:asc';

const STATUS_BADGE: Record<TaskStatus, string> = {
  TODO: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  COMPLETED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
};

/** Protected TeamFlow task workspace adapted for Spring Boot JWT + /tasks APIs. */
export function TasksWorkspace() {
  return (
    <ProtectedRoute>
      {(user) => <TasksWorkspaceInner user={user} />}
    </ProtectedRoute>
  );
}

function TasksWorkspaceInner({ user }: { user: PublicUser }) {
  const router = useRouter();
  const routerRef = useRef(router);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const [allTasks, setAllTasks] = useState<TaskItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingList, setLoadingList] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'tasks' | 'overview'>('tasks');

  // Filter & sort state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | ''>('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortOption, setSortOption] = useState<SortOption>('createdAt:desc');

  // Modal & delete confirmation state
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalFieldErrors, setModalFieldErrors] = useState<Record<string, string> | undefined>();

  const [pendingTaskIds, setPendingTaskIds] = useState<number[]>([]);
  const [deletingTask, setDeletingTask] = useState<TaskItem | null>(null);
  const [confirmDeleting, setConfirmDeleting] = useState(false);

  const handleApiError = useCallback((err: unknown, fallback: string) => {
    if (isUnauthorizedError(err)) {
      routerRef.current.replace('/login');
      return;
    }
    setError(formatErrorMessage(err, fallback));
  }, []);

  const refreshMetricsSnapshot = useCallback(async () => {
    const fullList = await fetchTasks();
    setAllTasks(fullList);
  }, []);

  const loadFilteredTasks = useCallback(async () => {
    setLoadingList(true);
    try {
      const filtered = await fetchTasks({ status: statusFilter, search });
      setTasks(filtered);
      if (!statusFilter && !search.trim()) {
        setAllTasks(filtered);
      }
    } catch (err) {
      handleApiError(err, 'Failed to load tasks');
    } finally {
      setLoadingList(false);
    }
  }, [statusFilter, search, handleApiError]);

  const initialLoadDoneRef = useRef(false);

  useEffect(() => {
    let active = true;

    async function loadInitial() {
      try {
        const list = await fetchTasks();
        if (!active) return;
        setTasks(list);
        setAllTasks(list);
      } catch (err) {
        if (!active) return;
        handleApiError(err, 'Failed to load tasks');
      } finally {
        if (active) {
          setLoading(false);
          initialLoadDoneRef.current = true;
        }
      }
    }

    void loadInitial();
    return () => {
      active = false;
    };
  }, [handleApiError]);

  useEffect(() => {
    if (!initialLoadDoneRef.current) return;
    const timer = window.setTimeout(() => {
      void loadFilteredTasks();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [statusFilter, search, loadFilteredTasks]);

  useEffect(() => {
    if (!deletingTask) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !confirmDeleting) {
        setDeletingTask(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deletingTask, confirmDeleting]);

  const metrics = useMemo(() => {
    const total = allTasks.length;
    const byStatus: Record<TaskStatus, number> = {
      TODO: 0,
      IN_PROGRESS: 0,
      COMPLETED: 0,
    };
    let overdue = 0;

    for (const item of allTasks) {
      byStatus[item.status] = (byStatus[item.status] ?? 0) + 1;
      if (isTaskOverdue(item.dueDate, item.status)) {
        overdue += 1;
      }
    }

    const completed = byStatus.COMPLETED;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
    const attentionTasks = allTasks.filter(
      (item) => isTaskOverdue(item.dueDate, item.status) || isTaskDueToday(item.dueDate, item.status)
    );

    return { total, overdue, completed, completionRate, byStatus, attentionTasks };
  }, [allTasks]);

  const visibleTasks = useMemo(() => {
    const base = overdueOnly
      ? tasks.filter((item) => isTaskOverdue(item.dueDate, item.status))
      : [...tasks];

    base.sort((a, b) => {
      if (sortOption === 'title:asc') {
        return a.title.localeCompare(b.title);
      }
      if (sortOption === 'dueDate:asc') {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    return base;
  }, [tasks, overdueOnly, sortOption]);

  function openCreateModal() {
    setError(null);
    setModalError(null);
    setModalFieldErrors(undefined);
    setEditingTask(null);
    setModalMode('create');
  }

  function openEditModal(task: TaskItem) {
    setError(null);
    setModalError(null);
    setModalFieldErrors(undefined);
    setEditingTask(task);
    setModalMode('edit');
  }

  async function handleModalSubmit(payload: TaskPayload) {
    setModalSubmitting(true);
    setModalError(null);
    setModalFieldErrors(undefined);
    setError(null);
    setSuccessMessage(null);

    try {
      if (modalMode === 'create') {
        const created = await createTask(payload);
        setSuccessMessage(`Created "${created.title}".`);
      } else if (modalMode === 'edit' && editingTask) {
        const updated = await updateTask(editingTask.id, payload);
        setSuccessMessage(`Saved changes to "${updated.title}".`);
      }
      setModalMode(null);
      setEditingTask(null);
      await Promise.all([loadFilteredTasks(), refreshMetricsSnapshot()]);
    } catch (err) {
      if (isUnauthorizedError(err)) {
        routerRef.current.replace('/login');
        return;
      }
      if (err instanceof ApiError) {
        setModalError(err.message);
        setModalFieldErrors(err.fieldErrors);
      } else {
        setModalError(formatErrorMessage(err, 'Unable to save task'));
      }
    } finally {
      setModalSubmitting(false);
    }
  }

  async function handleQuickStatusChange(task: TaskItem, nextStatus: TaskStatus) {
    if (task.status === nextStatus || pendingTaskIds.includes(task.id)) return;
    setError(null);
    setSuccessMessage(null);
    setPendingTaskIds((prev) => [...prev, task.id]);

    try {
      const updated = await patchTask(task.id, { status: nextStatus });
      setTasks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setAllTasks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSuccessMessage(`Updated "${updated.title}" to ${TASK_STATUS_LABEL[updated.status]}.`);
      if (statusFilter && updated.status !== statusFilter) {
        await loadFilteredTasks();
      }
    } catch (err) {
      handleApiError(err, 'Failed to update task status');
    } finally {
      setPendingTaskIds((prev) => prev.filter((id) => id !== task.id));
    }
  }

  async function handleConfirmDelete() {
    if (!deletingTask || confirmDeleting) return;
    setConfirmDeleting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      await deleteTask(deletingTask.id);
      setTasks((prev) => prev.filter((item) => item.id !== deletingTask.id));
      setAllTasks((prev) => prev.filter((item) => item.id !== deletingTask.id));
      setSuccessMessage(`Deleted "${deletingTask.title}".`);
      setDeletingTask(null);
    } catch (err) {
      handleApiError(err, 'Failed to delete task');
    } finally {
      setConfirmDeleting(false);
    }
  }

  const hasActiveFilters = Boolean(statusFilter || search.trim() || overdueOnly);

  return (
    <AppShell user={user}>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Task Workspace
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                user.role === 'ADMIN'
                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                  : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              {user.role === 'ADMIN' ? 'Admin View · All Users' : 'Personal Workspace'}
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {user.role === 'ADMIN'
              ? 'View, update, and manage tasks across every workspace user.'
              : 'Track your tasks, monitor due dates, and update status in real time.'}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
        >
          + New Task
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
        >
          <span>{successMessage}</span>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="ml-4 text-xs font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <section
        aria-label="Task overview metrics"
        className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Tasks</p>
          <p className="mt-1 text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
            {metrics.total}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Overdue Tasks</p>
          <p className="mt-1 text-2xl font-semibold text-red-600 dark:text-red-400">
            {metrics.overdue}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Completed</p>
          <div className="mt-1 flex items-baseline gap-2">
            <p className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
              {metrics.completed}
            </p>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              ({metrics.completionRate}%)
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">By Status</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {TASK_STATUS_OPTIONS.map((status) => (
              <span
                key={status}
                className="rounded-md bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              >
                {TASK_STATUS_LABEL[status]}: {metrics.byStatus[status]}
              </span>
            ))}
          </div>
        </div>
      </section>

      <nav
        aria-label="Workspace views"
        className="mb-6 flex gap-2 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800"
      >
        {(['tasks', 'overview'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            aria-pressed={activeTab === tab}
            onClick={() => setActiveTab(tab)}
            className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium capitalize transition-colors ${
              activeTab === tab
                ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                : 'border-transparent text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            {tab}
          </button>
        ))}
      </nav>

      {activeTab === 'tasks' && (
        <div className="space-y-6">
          <div className="grid gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-zinc-800 dark:bg-zinc-900">
            <input
              type="search"
              aria-label="Search tasks"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title or description..."
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as TaskStatus | '')}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              <option value="">All statuses</option>
              {TASK_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {TASK_STATUS_LABEL[status]}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort tasks"
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value as SortOption)}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              <option value="createdAt:desc">Newest first</option>
              <option value="dueDate:asc">Earliest due date</option>
              <option value="title:asc">Title (A–Z)</option>
            </select>
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={overdueOnly}
                  onChange={(e) => setOverdueOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-indigo-600"
                />
                Overdue only
              </label>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('');
                    setOverdueOnly(false);
                  }}
                  className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {loading || loadingList ? (
            <div className="space-y-3" role="status" aria-label="Loading tasks">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-24 animate-pulse rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
                />
              ))}
            </div>
          ) : visibleTasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                {hasActiveFilters
                  ? 'No matching tasks found.'
                  : 'No tasks yet. Create your first task to get started.'}
              </p>
              <div className="mt-4 flex justify-center gap-3">
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('');
                      setOverdueOnly(false);
                    }}
                    className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Clear filters
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                  >
                    + Create Task
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleTasks.map((task) => {
                const overdue = isTaskOverdue(task.dueDate, task.status);
                const dueToday = isTaskDueToday(task.dueDate, task.status);
                const taskPending = pendingTaskIds.includes(task.id);

                return (
                  <article
                    key={task.id}
                    className={`flex flex-col gap-4 rounded-xl border bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:bg-zinc-900 ${
                      overdue
                        ? 'border-red-300 dark:border-red-900/70'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                          {task.title}
                        </h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE[task.status]}`}
                        >
                          {TASK_STATUS_LABEL[task.status]}
                        </span>
                        {overdue && (
                          <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">
                            Overdue
                          </span>
                        )}
                        {dueToday && (
                          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            Due today
                          </span>
                        )}
                      </div>

                      {task.description && (
                        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                          {task.description}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap gap-4 text-xs text-zinc-500 dark:text-zinc-400">
                        <span>Due: {formatDueDate(task.dueDate)}</span>
                        {task.ownerName && (
                          <span>
                            Owner: {task.ownerName}
                            {user.role === 'ADMIN' && task.ownerEmail ? ` (${task.ownerEmail})` : ''}
                          </span>
                        )}
                        <span>Created {new Date(task.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Status for ${task.title}`}
                        disabled={taskPending}
                        value={task.status}
                        onChange={(e) =>
                          void handleQuickStatusChange(task, e.target.value as TaskStatus)
                        }
                        className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                      >
                        {TASK_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {TASK_STATUS_LABEL[opt]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={taskPending}
                        onClick={() => openEditModal(task)}
                        className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={taskPending}
                        onClick={() => setDeletingTask(task)}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'overview' && (
        <section aria-label="Workspace overview" className="space-y-6">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Progress Overview
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Calculated across all accessible tasks independent of active list filters.
              </p>
            </div>
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Completion rate: {metrics.completionRate}%
            </span>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h3 className="mb-4 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Tasks by Status
              </h3>
              <div className="space-y-3">
                {TASK_STATUS_OPTIONS.map((status) => {
                  const count = metrics.byStatus[status];
                  const pct = metrics.total > 0 ? Math.round((count / metrics.total) * 100) : 0;
                  return (
                    <div key={status}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span className="text-zinc-700 dark:text-zinc-300">
                          {TASK_STATUS_LABEL[status]}
                        </span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {count}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Due Today & Overdue
                </h3>
                <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">
                  {metrics.attentionTasks.length} needing attention
                </span>
              </div>
              {metrics.attentionTasks.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  No overdue or due-today tasks. You are caught up.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {metrics.attentionTasks.map((task) => {
                    const overdue = isTaskOverdue(task.dueDate, task.status);
                    return (
                      <li
                        key={task.id}
                        className="flex items-center justify-between gap-3 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                            {task.title}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {TASK_STATUS_LABEL[task.status]} ·{' '}
                            <span className={overdue ? 'text-red-600 dark:text-red-400' : ''}>
                              {overdue ? 'Overdue' : 'Due today'} ({formatDueDate(task.dueDate)})
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openEditModal(task)}
                          className="shrink-0 rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        >
                          Edit
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      {modalMode !== null && (
        <TaskModal
          key={`${modalMode}-${editingTask?.id ?? 'new'}`}
          mode={modalMode}
          initialTask={editingTask}
          submitting={modalSubmitting}
          error={modalError}
          fieldErrors={modalFieldErrors}
          onClose={() => {
            if (!modalSubmitting) {
              setModalMode(null);
              setEditingTask(null);
            }
          }}
          onSubmit={handleModalSubmit}
        />
      )}

      {deletingTask && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-task-heading"
          aria-describedby="delete-task-description"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
            <h2
              id="delete-task-heading"
              className="text-lg font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Delete Task
            </h2>
            <p
              id="delete-task-description"
              className="mt-2 text-sm text-zinc-600 dark:text-zinc-400"
            >
              Are you sure you want to delete &ldquo;{deletingTask.title}&rdquo;? This action
              cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={confirmDeleting}
                onClick={() => setDeletingTask(null)}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmDeleting}
                onClick={() => void handleConfirmDelete()}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {confirmDeleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
