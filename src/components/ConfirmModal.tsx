"use client";

import { useEffect } from "react";

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  destructive = true,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-desc"
    >
      <div
        aria-hidden="true"
        onClick={onCancel}
        className="fixed inset-0 bg-primary/40"
      />

      <div className="relative z-10 w-full max-w-[360px] rounded-card bg-surface-card border border-outline p-xl flex flex-col gap-lg">
        <div className="flex flex-col gap-xs">
          <h2
            id="confirm-modal-title"
            className="font-headline text-headline-md text-on-surface"
          >
            {title}
          </h2>
          <p
            id="confirm-modal-desc"
            className="font-body text-body-sm text-on-surface-muted text-pretty"
          >
            {description}
          </p>
        </div>

        <div className="flex items-center justify-end gap-sm">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center justify-center rounded-full bg-surface-subtle text-on-surface border border-outline px-lg py-xs font-label text-label-md hover:bg-outline transition-colors duration-state-change"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            className={`inline-flex items-center justify-center rounded-full px-lg py-xs font-label text-label-md transition-opacity duration-state-change hover:opacity-90 active:scale-[0.98] ${
              destructive
                ? "bg-recording text-on-recording"
                : "bg-primary text-on-primary"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
