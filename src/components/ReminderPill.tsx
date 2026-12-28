"use client";

import { Bell, CalendarPlus, Check, Download, Loader2, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  buildGoogleCalendarUrl,
  downloadIcsFile,
  formatReminderPill,
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from "@/lib/calendar";
import { db } from "@/lib/db";
import {
  cancelPushReminder,
  isIosNeedsInstall,
  isPushSupported,
  isStandalonePwa,
  schedulePushReminder,
} from "@/lib/push";
import { NoteRecord } from "@/types/note";

interface ReminderPillProps {
  note: NoteRecord;
  allowAdd?: boolean;
}

function getDefaultReminderMs(): number {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d.getTime();
}

export function ReminderPill({ note, allowAdd = false }: ReminderPillProps) {
  const [open, setOpen] = useState(false);
  const hasReminder = typeof note.reminderAt === "number" && Number.isFinite(note.reminderAt);
  const hasActivePush = Boolean(note.pushMessageId && note.pushScheduledAt);
  const [draftValue, setDraftValue] = useState(() =>
    toDatetimeLocalValue(hasReminder ? (note.reminderAt as number) : getDefaultReminderMs())
  );
  const [isScheduling, setIsScheduling] = useState(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [pushError, setPushError] = useState<string | null>(null);
  const [isStandalone, setIsStandalone] = useState(true);
  const [iosNeedsInstall, setIosNeedsInstall] = useState(false);
  const [pushSupported, setPushSupported] = useState(true);

  useEffect(() => {
    setIsStandalone(isStandalonePwa());
    setIosNeedsInstall(isIosNeedsInstall());
    setPushSupported(isPushSupported());
  }, []);

  useEffect(() => {
    if (typeof note.reminderAt === "number" && Number.isFinite(note.reminderAt)) {
      setDraftValue(toDatetimeLocalValue(note.reminderAt));
    }
  }, [note.reminderAt]);

  if (!hasReminder && !allowAdd) return null;

  const activeMs = fromDatetimeLocalValue(draftValue) ?? note.reminderAt ?? getDefaultReminderMs();
  const eventTitle = note.reminderTitle || note.title;
  const eventDetails = note.cleanText;
  const isRescheduleNeeded =
    hasActivePush &&
    typeof note.pushScheduledAt === "number" &&
    Math.abs(activeMs - note.pushScheduledAt) > 60_000;

  const handleDateChange = async (value: string) => {
    setDraftValue(value);
    setPushMessage(null);
    setPushError(null);
    const ms = fromDatetimeLocalValue(value);
    if (!ms) return;
    await db.notes.update(note.id, {
      reminderAt: ms,
      reminderTitle: eventTitle,
      reminderTimeAssumed: false,
      updatedAt: Date.now(),
    });
  };

  const handleOpen = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPushMessage(null);
    setPushError(null);
    if (!hasReminder) {
      const initialMs = getDefaultReminderMs();
      setDraftValue(toDatetimeLocalValue(initialMs));
      await db.notes.update(note.id, {
        reminderAt: initialMs,
        reminderTitle: note.title,
        reminderTimeAssumed: true,
        updatedAt: Date.now(),
      });
    }
    setOpen(true);
  };

  const handleSchedulePush = async () => {
    setPushError(null);
    setPushMessage(null);
    setIsScheduling(true);
    try {
      const { messageId } = await schedulePushReminder({
        title: eventTitle,
        body: eventDetails.slice(0, 140),
        noteId: note.id,
        fireAtMs: activeMs,
        previousMessageId: note.pushMessageId,
      });
      await db.notes.update(note.id, {
        reminderAt: activeMs,
        reminderTitle: eventTitle,
        pushMessageId: messageId,
        pushScheduledAt: activeMs,
        updatedAt: Date.now(),
      });
      setPushMessage(`Sutra alert scheduled for ${formatReminderPill(activeMs)}.`);
    } catch (err) {
      setPushError(
        err instanceof Error
          ? err.message
          : "Could not schedule Sutra notification. Use Calendar below."
      );
    } finally {
      setIsScheduling(false);
    }
  };

  const handleCancelPush = async () => {
    setIsScheduling(true);
    setPushError(null);
    try {
      await cancelPushReminder(note.pushMessageId);
      await db.notes.update(note.id, {
        pushMessageId: undefined,
        pushScheduledAt: undefined,
        updatedAt: Date.now(),
      });
      setPushMessage("Sutra alert cancelled.");
    } finally {
      setIsScheduling(false);
    }
  };

  const handleRemove = async () => {
    await cancelPushReminder(note.pushMessageId);
    await db.notes.update(note.id, {
      reminderAt: undefined,
      reminderTitle: undefined,
      reminderTimeAssumed: undefined,
      pushMessageId: undefined,
      pushScheduledAt: undefined,
      updatedAt: Date.now(),
    });
    setOpen(false);
  };

  const handleGoogleCalendar = () => {
    const url = buildGoogleCalendarUrl({
      title: eventTitle,
      details: eventDetails,
      startMs: activeMs,
      durationMinutes: 30,
    });
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleDownloadIcs = () => {
    downloadIcsFile({
      title: eventTitle,
      details: eventDetails,
      startMs: activeMs,
      durationMinutes: 30,
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label={
          hasReminder
            ? `Reminder set for ${formatReminderPill(note.reminderAt as number)}`
            : "Add reminder"
        }
        className={`inline-flex items-center gap-1 rounded-full px-sm py-xs font-mono text-[10px] uppercase border transition-colors duration-state-change ${
          hasReminder
            ? "bg-tag-action text-on-tag-action border-outline hover:opacity-90"
            : "bg-surface-card text-on-surface-muted border-outline hover:text-on-surface hover:bg-surface-subtle"
        }`}
      >
        <Bell className="w-3 h-3 shrink-0" strokeWidth={1.9} />
        <span className="tabular-nums">
          {hasReminder ? formatReminderPill(note.reminderAt as number) : "Add Reminder"}
        </span>
        {hasActivePush && <Check className="w-2.5 h-2.5 shrink-0" strokeWidth={2.5} />}
      </button>

      {open && (
        <>
          <div
            aria-hidden="true"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
            className="fixed inset-0 bg-primary/40 z-40"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Set reminder"
            onClick={(e) => e.stopPropagation()}
            className="sheet-enter fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[680px] z-50 bg-surface-card rounded-t-sheet border-t border-x border-outline px-lg pt-md pb-2xl flex flex-col gap-md max-h-[90vh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-outline mx-auto" />

            <div className="flex items-center justify-between gap-md">
              <div className="flex items-center gap-xs text-on-surface-muted">
                <Bell className="w-4 h-4" strokeWidth={1.75} />
                <span className="font-mono text-mono-xs uppercase">REMINDER</span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close reminder dialog"
                className="inline-flex items-center justify-center w-8 h-8 rounded-full text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-xs">
              <p className="font-headline text-headline-md text-on-surface text-balance">
                {eventTitle}
              </p>
              {note.reminderTimeAssumed && (
                <p className="font-body text-body-sm text-on-surface-muted">
                  No time was mentioned, so we defaulted to 9:00 AM. Adjust below if needed.
                </p>
              )}
            </div>

            <label className="flex flex-col gap-xs">
              <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
                Date &amp; Time
              </span>
              <input
                type="datetime-local"
                value={draftValue}
                onChange={(e) => void handleDateChange(e.target.value)}
                className="w-full rounded-md bg-surface border border-outline px-md py-sm font-mono text-body-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>

            {/* Clear PWA Requirement Notice */}
            {(!isStandalone || iosNeedsInstall || !pushSupported) && (
              <div className="rounded-md bg-surface-subtle border border-outline px-md py-sm">
                <p className="font-body text-body-sm text-on-surface-subtle text-pretty">
                  Install Sutra as a PWA (<strong>Add to Home Screen</strong>) to get notifications directly from Sutra. Otherwise, your calendar app below will act as the fallback.
                </p>
              </div>
            )}

            {pushMessage && (
              <div className="rounded-md bg-tag-idea/50 border border-outline px-md py-sm">
                <p className="font-body text-body-sm text-on-tag-idea">{pushMessage}</p>
              </div>
            )}

            {pushError && (
              <div className="rounded-md bg-surface border border-recording/40 px-md py-sm">
                <p className="font-body text-body-sm text-recording text-pretty">{pushError}</p>
              </div>
            )}

            {/* Primary: Direct Sutra Web Push */}
            <div className="flex flex-col gap-xs">
              <button
                type="button"
                disabled={isScheduling || iosNeedsInstall || !pushSupported}
                onClick={() => void handleSchedulePush()}
                className="w-full inline-flex items-center justify-center gap-sm rounded-full bg-primary text-on-primary px-lg py-md font-label text-label-md hover:opacity-90 active:scale-[0.99] disabled:opacity-50 transition-all duration-state-change"
              >
                {isScheduling ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : hasActivePush && !isRescheduleNeeded ? (
                  <Check className="w-4 h-4" strokeWidth={2} />
                ) : (
                  <Bell className="w-4 h-4" strokeWidth={1.75} />
                )}
                <span>
                  {hasActivePush && !isRescheduleNeeded
                    ? "Sutra alert scheduled"
                    : hasActivePush
                    ? "Update Sutra alert"
                    : "Notify me via Sutra"}
                </span>
              </button>

              {hasActivePush && (
                <button
                  type="button"
                  disabled={isScheduling}
                  onClick={() => void handleCancelPush()}
                  className="self-center font-mono text-[10px] uppercase text-on-surface-muted underline underline-offset-4 hover:text-on-surface py-1"
                >
                  Cancel Sutra alert
                </button>
              )}
            </div>

            {/* Fallback: Calendar Apps */}
            <div className="flex items-center gap-sm">
              <span className="h-px flex-1 bg-outline" />
              <span className="font-mono text-[10px] uppercase text-on-surface-muted">
                Or use your calendar
              </span>
              <span className="h-px flex-1 bg-outline" />
            </div>

            <div className="flex flex-col gap-sm">
              <button
                type="button"
                onClick={handleGoogleCalendar}
                className="w-full inline-flex items-center justify-center gap-sm rounded-full bg-surface-card text-on-surface border border-outline px-lg py-sm font-label text-label-md hover:bg-surface-subtle transition-colors duration-state-change"
              >
                <CalendarPlus className="w-4 h-4" strokeWidth={1.75} />
                Add to Google Calendar
              </button>

              <button
                type="button"
                onClick={handleDownloadIcs}
                className="w-full inline-flex items-center justify-center gap-sm rounded-full bg-surface-card text-on-surface border border-outline px-lg py-sm font-label text-label-md hover:bg-surface-subtle transition-colors duration-state-change"
              >
                <Download className="w-4 h-4" strokeWidth={1.75} />
                Download .ics (Apple / Outlook)
              </button>

              <button
                type="button"
                onClick={() => void handleRemove()}
                className="w-full inline-flex items-center justify-center rounded-full px-lg py-xs font-label text-label-md text-recording hover:bg-surface-subtle transition-colors duration-state-change"
              >
                Remove reminder
              </button>
            </div>
          </section>
        </>
      )}
    </>
  );
}
