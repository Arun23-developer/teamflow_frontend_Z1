import type { TaskResponse, TaskStatus } from "@/types/api";

export const TASK_STATUSES: TaskStatus[] = ["TODO", "IN_PROGRESS", "COMPLETED"];

export const TASK_STATUS_META: Record<
  TaskStatus,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    dotClass: string;
    columnAccentClass: string;
  }
> = {
  TODO: {
    label: "To Do",
    shortLabel: "To Do",
    badgeClass:
      "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200 dark:bg-slate-800/80 dark:text-slate-200 dark:ring-slate-700",
    dotClass: "bg-slate-500",
    columnAccentClass: "border-t-slate-400",
  },
  IN_PROGRESS: {
    label: "In Progress",
    shortLabel: "In Progress",
    badgeClass:
      "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30",
    dotClass: "bg-amber-500",
    columnAccentClass: "border-t-amber-500",
  },
  COMPLETED: {
    label: "Completed",
    shortLabel: "Completed",
    badgeClass:
      "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30",
    dotClass: "bg-emerald-500",
    columnAccentClass: "border-t-emerald-500",
  },
};

function parseLocalDate(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export type DueDateState = "overdue" | "today" | "upcoming" | "none";

export function getDueDateState(
  dueDate: string | null,
  status: TaskStatus
): DueDateState {
  if (!dueDate) {
    return "none";
  }

  const parsed = parseLocalDate(dueDate);
  if (!parsed) {
    return "none";
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (parsed.getTime() < today.getTime()) {
    return status === "COMPLETED" ? "upcoming" : "overdue";
  }
  if (parsed.getTime() === today.getTime()) {
    return status === "COMPLETED" ? "upcoming" : "today";
  }
  return "upcoming";
}

export function formatDueDate(dueDate: string | null): string {
  if (!dueDate) {
    return "No due date";
  }
  const parsed = parseLocalDate(dueDate);
  if (!parsed) {
    return dueDate;
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parsed);
}

export function formatDateTime(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) {
    return "—";
  }
  const parsed = new Date(isoDateTime);
  if (Number.isNaN(parsed.getTime())) {
    return isoDateTime;
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);
}

export interface TaskCounts {
  total: number;
  todo: number;
  inProgress: number;
  completed: number;
  overdue: number;
}

export function computeTaskCounts(tasks: TaskResponse[]): TaskCounts {
  let todo = 0;
  let inProgress = 0;
  let completed = 0;
  let overdue = 0;

  for (const task of tasks) {
    if (task.status === "TODO") todo += 1;
    else if (task.status === "IN_PROGRESS") inProgress += 1;
    else if (task.status === "COMPLETED") completed += 1;

    if (getDueDateState(task.dueDate, task.status) === "overdue") {
      overdue += 1;
    }
  }

  return {
    total: tasks.length,
    todo,
    inProgress,
    completed,
    overdue,
  };
}
