"use client";

import { Pause, Play, Square } from "lucide-react";
import { type CaptureLanguage, formatTimerPadded } from "@/lib/format";
import { getCaptureLanguageBadge } from "@/lib/languages";

interface VoiceRecordingSheetProps {
  open: boolean;
  isPaused: boolean;
  elapsedSec: number;
  maxDurationSec?: number;
  levels: number[];
  languageLabel?: string;
  language?: CaptureLanguage;
  onLanguageChange?: (lang: CaptureLanguage) => void;
  isProcessing?: boolean;
  error?: string | null;
  onCancel: () => void;
  onStopAndSave: () => void;
  onTogglePause: () => void;
}

const RECORDER_LANG_OPTIONS: Array<{ key: CaptureLanguage; label: string; aria: string }> = [
  { key: "en-IN", label: "EN", aria: "English dictation" },
  { key: "hi-IN", label: "हि", aria: "Hindi dictation" },
  { key: "auto", label: "Hinglish", aria: "Hinglish dictation" },
];

export function VoiceRecordingSheet({
  open,
  isPaused,
  elapsedSec,
  maxDurationSec = 30,
  levels,
  languageLabel,
  language,
  onLanguageChange,
  isProcessing = false,
  error,
  onCancel,
  onStopAndSave,
  onTogglePause,
}: VoiceRecordingSheetProps) {
  if (!open) return null;

  const remainingSec = Math.max(0, maxDurationSec - elapsedSec);
  const isNearLimit = !isProcessing && remainingSec <= 5;
  const pct = Math.min(100, (elapsedSec / maxDurationSec) * 100);

  return (
    <>
      {/* Dimmed Backdrop */}
      <div
        aria-hidden="true"
        onClick={!isProcessing ? onCancel : undefined}
        className="fixed inset-0 bg-primary/40 z-40"
      />

      {/* Elevated Bottom Sheet */}
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Active Voice Recording"
        className="sheet-enter fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[680px] z-50 bg-surface-card rounded-t-sheet border-t border-x border-outline px-2xl pt-md pb-3xl flex flex-col gap-2xl"
      >
        {/* Sheet Handle */}
        <div className="w-10 h-1 rounded-full bg-outline mx-auto" />

        {/* Top Indicator Row */}
        <div className="flex items-center justify-between gap-md">
          <div className="inline-flex items-center gap-sm">
            <span
              className={`inline-block w-2.5 h-2.5 rounded-full bg-recording ${
                !isPaused && !isProcessing ? "rec-dot" : "opacity-50"
              }`}
            />
            <span
              className={`font-mono text-mono-xs tabular-nums ${
                isNearLimit ? "text-recording" : "text-on-surface"
              }`}
            >
              {isProcessing
                ? "CLEANING..."
                : `${formatTimerPadded(elapsedSec)} / ${formatTimerPadded(maxDurationSec)}`}
            </span>
          </div>

          {language && onLanguageChange && ["auto", "en-IN", "hi-IN"].includes(language) ? (
            <div
              role="group"
              aria-label="Recording language"
              className="inline-flex items-center rounded-full bg-surface-subtle border border-outline p-0.5"
            >
              {RECORDER_LANG_OPTIONS.map((opt) => {
                const active = language === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    aria-label={opt.aria}
                    disabled={isProcessing}
                    onClick={() => onLanguageChange(opt.key)}
                    className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase leading-none transition-colors duration-state-change disabled:opacity-60 ${
                      active
                        ? "bg-primary text-on-primary"
                        : "text-on-surface-muted hover:text-on-surface"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="inline-flex items-center rounded-full bg-surface-subtle text-on-surface-subtle border border-outline px-md py-xs font-mono text-mono-xs uppercase">
              {language ? getCaptureLanguageBadge(language) : languageLabel || "Auto · 22 Indic"}
            </span>
          )}
        </div>

        {/* 30s Limit Hairline Progress Bar */}
        <div
          aria-hidden="true"
          className="w-full h-1 rounded-full bg-surface-subtle overflow-hidden -mt-lg"
        >
          <div
            style={{ transform: `scaleX(${isProcessing ? 1 : pct / 100})` }}
            className={`h-full w-full origin-left rounded-full transition-transform duration-300 ease-linear ${
              isNearLimit ? "bg-recording" : "bg-primary"
            }`}
          />
        </div>

        {/* Real-Time Audio Waveform */}
        <div className="py-lg flex flex-col items-center gap-lg">
          <div aria-hidden="true" className="flex items-center justify-center gap-1 h-20">
            {levels.map((level, idx) => {
              const heightPx = Math.round(14 + level * 66);
              const isPeak = level > 0.55;
              const isLow = level < 0.3;
              return (
                <span
                  key={idx}
                  style={{ height: `${heightPx}px` }}
                  className={`w-1 rounded-full transition-[height] duration-75 ${
                    isProcessing
                      ? "bg-outline"
                      : isPeak
                      ? "bg-primary"
                      : isLow
                      ? "bg-outline"
                      : "bg-on-surface-muted"
                  }`}
                />
              );
            })}
          </div>

          <p
            className={`font-body text-body-sm text-center text-pretty max-w-[280px] ${
              isNearLimit ? "text-recording" : "text-on-surface-muted"
            }`}
          >
            {isProcessing
              ? "Running Sarvam Dictate cleanup and 105B refinement…"
              : error
              ? error
              : isNearLimit
              ? `${remainingSec}s remaining — auto-stops at ${maxDurationSec}s (Dictate limit).`
              : "Speak naturally. Self-corrections and fillers will be cleaned automatically."}
          </p>
        </div>

        {/* Bottom Controls */}
        <div className="flex items-center justify-between gap-lg pt-sm">
          <button
            type="button"
            disabled={isProcessing}
            onClick={onCancel}
            className="inline-flex items-center justify-center rounded-full bg-transparent text-on-surface-muted px-lg py-sm font-label text-label-md hover:text-on-surface hover:bg-surface-subtle disabled:opacity-40 transition-colors duration-state-change"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={onStopAndSave}
            aria-label="Stop and save recording"
            className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-recording text-on-recording disabled:opacity-50 transition-transform duration-state-change hover:opacity-90 active:scale-95"
          >
            <Square className="w-6 h-6 fill-current" strokeWidth={0} />
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={onTogglePause}
            aria-label={isPaused ? "Resume recording" : "Pause recording"}
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-subtle text-on-surface border border-outline hover:bg-outline disabled:opacity-40 transition-colors duration-state-change"
          >
            {isPaused ? (
              <Play className="w-5 h-5 fill-current" strokeWidth={1.75} />
            ) : (
              <Pause className="w-5 h-5" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </section>
    </>
  );
}
