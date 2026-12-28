"use client";

import { Camera, Keyboard, Mic, Sparkles, X } from "lucide-react";
import { useEffect } from "react";

interface HowItWorksSheetProps {
  open: boolean;
  onClose: () => void;
}

export function HowItWorksSheet({ open, onClose }: HowItWorksSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-primary/40 z-40"
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-sutra-title"
        className="sheet-enter fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[680px] z-50 bg-surface-card rounded-t-sheet border-t border-x border-outline px-lg pt-md pb-2xl flex flex-col gap-lg max-h-[88vh] overflow-y-auto"
      >
        <div className="w-10 h-1 rounded-full bg-outline mx-auto" />

        <div className="flex items-start justify-between gap-md">
          <div className="flex flex-col gap-xs">
            <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
              ABOUT SUTRA
            </span>
            <h2
              id="about-sutra-title"
              className="font-headline text-headline-lg text-on-surface text-balance"
            >
              Zero-friction AI notes. No folders, no login.
            </h2>
            <p className="font-body text-body-sm text-on-surface-muted text-pretty">
              Drop in messy voice notes, photos, or text. Sutra cleans, tags, schedules reminders, and keeps what matters automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about dialog"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle shrink-0 transition-colors duration-state-change"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Ways to Capture */}
        <div className="flex flex-col gap-sm">
          <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
            CAPTURE
          </span>
          <div className="rounded-card border border-outline bg-surface divide-y divide-outline">
            <div className="p-md flex items-start gap-md">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-surface-card border border-outline text-on-surface shrink-0">
                <Mic className="w-4 h-4" strokeWidth={1.75} />
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-title-md text-on-surface">Speak</span>
                <p className="font-body text-body-sm text-on-surface-muted text-pretty">
                  English, Hindi, Hinglish, or 22 Indic languages. Fillers are stripped and turned into clean titles and checklists.
                </p>
              </div>
            </div>

            <div className="p-md flex items-start gap-md">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-surface-card border border-outline text-on-surface shrink-0">
                <Camera className="w-4 h-4" strokeWidth={1.75} />
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-title-md text-on-surface">Scan</span>
                <p className="font-body text-body-sm text-on-surface-muted text-pretty">
                  Handwritten pages become Markdown. Medicine strips and product labels distill into crisp 1-line action items.
                </p>
              </div>
            </div>

            <div className="p-md flex items-start gap-md">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-surface-card border border-outline text-on-surface shrink-0">
                <Keyboard className="w-4 h-4" strokeWidth={1.75} />
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-title-md text-on-surface">Type &amp; Recall</span>
                <p className="font-body text-body-sm text-on-surface-muted text-pretty">
                  Quick-type reminders with automatic dates, hear a spoken task brief, and search your memory with Ask Your Notes.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 3-Tier Memory Lifecycle */}
        <div className="flex flex-col gap-sm">
          <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
            AUTO-ORGANIZED MEMORY
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-sm">
            <div className="rounded-md border border-outline bg-surface p-md flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase text-on-tag-action">
                Ephemeral
              </span>
              <p className="font-body text-body-sm text-on-surface-muted text-pretty">
                Chores &amp; errands. Cleared 24h after you tick them off.
              </p>
            </div>
            <div className="rounded-md border border-outline bg-surface p-md flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase text-on-surface-subtle">
                Episodic
              </span>
              <p className="font-body text-body-sm text-on-surface-muted text-pretty">
                Events &amp; logs. Moves to History after 48h, always searchable.
              </p>
            </div>
            <div className="rounded-md border border-outline bg-surface p-md flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase text-on-tag-idea">
                Evergreen
              </span>
              <p className="font-body text-body-sm text-on-surface-muted text-pretty">
                Ideas &amp; quotes. Kept permanently in your inbox and search.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-xs text-on-surface-muted">
          <Sparkles className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
          <p className="font-mono text-[10px] uppercase text-pretty">
            Stored locally in your browser · Powered by Sarvam AI
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full inline-flex items-center justify-center rounded-full bg-primary text-on-primary px-lg py-md font-label text-label-md hover:opacity-90 active:scale-[0.99] transition-all duration-state-change"
        >
          Got it
        </button>
      </section>
    </>
  );
}
