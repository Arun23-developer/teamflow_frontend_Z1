"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ApiError, createTaskApi, updateTaskApi } from "@/lib/api";
import { TASK_STATUSES, TASK_STATUS_META } from "@/lib/tasks";
import type { TaskResponse, TaskStatus } from "@/types/api";

interface TaskModalProps {
  isOpen: boolean;
  task: TaskResponse | null;
  onClose: () => void;
  onSaved: (savedTask: TaskResponse, mode: "create" | "edit") => void;
}

export function TaskModal({ isOpen, task, onClose, onSaved }: TaskModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(event) => event.stopPropagation()}
      >
        <TaskModalForm
          key={task ? `edit-${task.id}` : "create-task"}
          task={task}
          onClose={onClose}
          onSaved={onSaved}
        />
      </div>
    </div>
  );
}

interface TaskModalFormProps {
  task: TaskResponse | null;
  onClose: () => void;
  onSaved: (savedTask: TaskResponse, mode: "create" | "edit") => void;
}

function TaskModalForm({ task, onClose, onSaved }: TaskModalFormProps) {
  const isEditing = task !== null;
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "TODO");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    const nextFieldErrors: Record<string, string> = {};

    if (!trimmedTitle) {
      nextFieldErrors.title = "Title is required";
    } else if (trimmedTitle.length > 150) {
      nextFieldErrors.title = "Title must not exceed 150 characters";
    }

    if (description.length > 2000) {
      nextFieldErrors.description = "Description must not exceed 2000 characters";
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setErrorMessage("Please fix the highlighted fields before saving.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setFieldErrors({});

    try {
      const payload = {
        title: trimmedTitle,
        description: description.trim() ? description.trim() : null,
        status,
        dueDate: dueDate.trim() ? dueDate.trim() : null,
      };

      const saved = isEditing
        ? await updateTaskApi(task.id, payload)
        : await createTaskApi(payload);

      onSaved(saved, isEditing ? "edit" : "create");
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
        if (error.fieldErrors) {
          setFieldErrors(error.fieldErrors);
        }
      } else {
        setErrorMessage("Unable to save task. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2
            id="task-modal-title"
            className="text-lg font-semibold text-slate-900 dark:text-white"
          >
            {isEditing ? "Edit Task" : "Create New Task"}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {isEditing
              ? "Update task details, workflow status, or target due date."
              : "Add a new task to your TeamFlow workspace."}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label="Close modal"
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

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {errorMessage}
        </div>
      )}

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor="task-title-input"
            className="text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Title <span className="text-rose-500">*</span>
          </label>
          <span className="text-xs text-slate-400 tabular-nums">
            {title.length}/150
          </span>
        </div>
        <input
          id="task-title-input"
          type="text"
          maxLength={150}
          autoFocus
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g., Finalize sprint planning notes"
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />
        {fieldErrors.title && (
          <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
            {fieldErrors.title}
          </p>
        )}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor="task-description-input"
            className="text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Description
          </label>
          <span className="text-xs text-slate-400 tabular-nums">
            {description.length}/2000
          </span>
        </div>
        <textarea
          id="task-description-input"
          rows={4}
          maxLength={2000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Outline deliverables, acceptance criteria, or context..."
          className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />
        {fieldErrors.description && (
          <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
            {fieldErrors.description}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="task-status-select"
            className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Status
          </label>
          <select
            id="task-status-select"
            value={status}
            onChange={(event) => setStatus(event.target.value as TaskStatus)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            {TASK_STATUSES.map((option) => (
              <option key={option} value={option}>
                {TASK_STATUS_META[option].label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="task-due-date-input"
              className="text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Due Date
            </label>
            {dueDate && (
              <button
                type="button"
                onClick={() => setDueDate("")}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
              >
                Clear
              </button>
            )}
          </div>
          <input
            id="task-due-date-input"
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          {fieldErrors.dueDate && (
            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
              {fieldErrors.dueDate}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting
            ? isEditing
              ? "Saving..."
              : "Creating..."
            : isEditing
            ? "Save Changes"
            : "Create Task"}
        </button>
      </div>
    </form>
  );
}
