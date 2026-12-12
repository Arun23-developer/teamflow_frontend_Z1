'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  TASK_STATUS_LABEL,
  TASK_STATUS_OPTIONS,
  type TaskItem,
  type TaskPayload,
  type TaskStatus,
} from '@/lib/api';

interface TaskModalProps {
  mode: 'create' | 'edit';
  initialTask?: TaskItem | null;
  submitting: boolean;
  error: string | null;
  fieldErrors?: Record<string, string>;
  onClose: () => void;
  onSubmit: (payload: TaskPayload) => Promise<void>;
}

/** Shared accessible modal dialog for creating and editing tasks. */
export function TaskModal({
  mode,
  initialTask,
  submitting,
  error,
  fieldErrors,
  onClose,
  onSubmit,
}: TaskModalProps) {
  const isEdit = mode === 'edit' && Boolean(initialTask);

  const [title, setTitle] = useState(isEdit ? (initialTask?.title ?? '') : '');
  const [description, setDescription] = useState(isEdit ? (initialTask?.description ?? '') : '');
  const [status, setStatus] = useState<TaskStatus>(
    isEdit && initialTask ? initialTask.status : 'TODO'
  );
  const [dueDate, setDueDate] = useState(
    isEdit && initialTask?.dueDate ? initialTask.dueDate.slice(0, 10) : ''
  );
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [submitting, onClose]);

  const headingId = mode === 'create' ? 'new-task-heading' : 'edit-task-heading';
  const combinedError = localError || error;

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setLocalError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle || trimmedTitle.length > 150) {
      setLocalError('Task title is required (max 150 characters).');
      return;
    }
    if (description.length > 2000) {
      setLocalError('Description must be 2000 characters or fewer.');
      return;
    }

    await onSubmit({
      title: trimmedTitle,
      description: description.trim() || null,
      status,
      dueDate: dueDate ? dueDate : null,
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 id={headingId} className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            {mode === 'create' ? 'New Task' : 'Edit Task'}
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-zinc-800"
          >
            Close
          </button>
        </div>

        {combinedError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
          >
            {combinedError}
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="task-modal-title"
              className="mb-1.5 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Title *
            </label>
            <input
              id="task-modal-title"
              name="title"
              type="text"
              required
              maxLength={150}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Implement API validation"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            {fieldErrors?.title && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.title}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="task-modal-description"
              className="mb-1.5 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Description
            </label>
            <textarea
              id="task-modal-description"
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Details, acceptance criteria, or links..."
              className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            {fieldErrors?.description && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {fieldErrors.description}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="task-modal-status"
                className="mb-1.5 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Status
              </label>
              <select
                id="task-modal-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                {TASK_STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {TASK_STATUS_LABEL[opt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-modal-due-date"
                className="mb-1.5 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Due Date
              </label>
              <input
                id="task-modal-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting
                ? mode === 'create'
                  ? 'Creating...'
                  : 'Saving...'
                : mode === 'create'
                  ? 'Create Task'
                  : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
