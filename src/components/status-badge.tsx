"use client";

import { TASK_STATUSES, TASK_STATUS_META } from "@/lib/tasks";
import type { TaskStatus } from "@/types/api";

export function StatusBadge({ status }: { status: TaskStatus }) {
  const meta = TASK_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}

interface StatusSelectProps {
  value: TaskStatus;
  disabled?: boolean;
  onChange: (nextStatus: TaskStatus) => void;
  ariaLabel?: string;
}

export function StatusSelect({
  value,
  disabled = false,
  onChange,
  ariaLabel = "Task status",
}: StatusSelectProps) {
  const meta = TASK_STATUS_META[value];

  return (
    <select
      aria-label={ariaLabel}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as TaskStatus)}
      className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-60 ${meta.badgeClass}`}
    >
      {TASK_STATUSES.map((statusOption) => (
        <option
          key={statusOption}
          value={statusOption}
          className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
        >
          {TASK_STATUS_META[statusOption].label}
        </option>
      ))}
    </select>
  );
}
