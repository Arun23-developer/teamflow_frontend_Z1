"use client";

import { useEffect } from "react";
import { StatusSelect } from "@/components/status-badge";
import {
  formatDateTime,
  formatDueDate,
  getDueDateState,
} from "@/lib/tasks";
import type { TaskResponse, TaskStatus } from "@/types/api";

interface TaskDetailModalProps {
  task: TaskResponse | null;
  statusUpdating: boolean;
  onClose: () => void;
  onStatusChange: (task: TaskResponse, nextStatus: TaskStatus) => void;
  onEdit: (task: TaskResponse) => void;
  onDelete: (task: TaskResponse) => void;
}

export function TaskDetailModal({
  task,
  statusUpdating,
  onClose,
  onStatusChange,
  onEdit,
  onDelete,
}: TaskDetailModalProps) {
  useEffect(() => {
    if (!task) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [task, onClose]);

  if (!task) {
    return null;
  }

  const dueState = getDueDateState(task.dueDate, task.status);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                TF-{task.id}
              </span>
              <StatusSelect
                value={task.status}
                disabled={statusUpdating}
                onChange={(nextStatus) => onStatusChange(task, nextStatus)}
                ariaLabel={`Change status for ${task.title}`}
              />
              {dueState === "overdue" && (
                <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30">
                  Overdue
                </span>
              )}
              {dueState === "today" && (
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30">
                  Due Today
                </span>
              )}
            </div>
            <h2
              id="task-detail-title"
              className="text-xl font-semibold text-slate-900 dark:text-white"
            >
              {task.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close details"
          >
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path
                fillRule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Description
          </h3>
          {task.description ? (
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              {task.description}
            </p>
          ) : (
            <p className="mt-2 text-sm italic text-slate-400 dark:text-slate-500">
              No description provided.
            </p>
          )}
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Owner
            </dt>
            <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">
              {task.ownerName ?? "Unknown"}
            </dd>
            {task.ownerEmail && (
              <dd className="text-xs text-slate-500 dark:text-slate-400">
                {task.ownerEmail}
              </dd>
            )}
          </div>

          <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Due Date
            </dt>
            <dd
              className={`mt-1 font-medium tabular-nums ${
                dueState === "overdue"
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-slate-900 dark:text-slate-100"
              }`}
            >
              {formatDueDate(task.dueDate)}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Created
            </dt>
            <dd className="mt-1 text-slate-700 tabular-nums dark:text-slate-300">
              {formatDateTime(task.createdAt)}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Last Updated
            </dt>
            <dd className="mt-1 text-slate-700 tabular-nums dark:text-slate-300">
              {formatDateTime(task.updatedAt)}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onDelete(task)}
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
          >
            Delete Task
          </button>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => onEdit(task)}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
            >
              Edit Task
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
