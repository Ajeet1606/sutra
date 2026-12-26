"use client";

import { Bell, CalendarPlus, Download, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  buildGoogleCalendarUrl,
  downloadIcsFile,
  formatReminderPill,
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from "@/lib/calendar";
import { db } from "@/lib/db";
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
  const [draftValue, setDraftValue] = useState(() =>
    toDatetimeLocalValue(hasReminder ? (note.reminderAt as number) : getDefaultReminderMs())
  );

  useEffect(() => {
    if (typeof note.reminderAt === "number" && Number.isFinite(note.reminderAt)) {
      setDraftValue(toDatetimeLocalValue(note.reminderAt));
    }
  }, [note.reminderAt]);

  if (!hasReminder && !allowAdd) return null;

  const activeMs = fromDatetimeLocalValue(draftValue) ?? note.reminderAt ?? getDefaultReminderMs();
  const eventTitle = note.reminderTitle || note.title;
  const eventDetails = note.cleanText;

  const handleDateChange = async (value: string) => {
    setDraftValue(value);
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

  const handleRemove = async () => {
    await db.notes.update(note.id, {
      reminderAt: undefined,
      reminderTitle: undefined,
      reminderTimeAssumed: undefined,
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
            ? `Reminder scheduled for ${formatReminderPill(note.reminderAt as number)}`
            : "Add calendar reminder"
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
            aria-label="Add reminder to calendar"
            onClick={(e) => e.stopPropagation()}
            className="sheet-enter fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[680px] z-50 bg-surface-card rounded-t-sheet border-t border-x border-outline px-lg pt-md pb-2xl flex flex-col gap-lg"
          >
            <div className="w-10 h-1 rounded-full bg-outline mx-auto" />

            <div className="flex items-center justify-between gap-md">
              <div className="flex items-center gap-xs text-on-surface-muted">
                <Bell className="w-4 h-4" strokeWidth={1.75} />
                <span className="font-mono text-mono-xs uppercase">CALENDAR REMINDER</span>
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

            <div className="flex flex-col gap-sm">
              <button
                type="button"
                onClick={handleGoogleCalendar}
                className="w-full inline-flex items-center justify-center gap-sm rounded-full bg-primary text-on-primary px-lg py-md font-label text-label-md hover:opacity-90 active:scale-[0.99] transition-all duration-state-change"
              >
                <CalendarPlus className="w-4 h-4" strokeWidth={1.75} />
                Add to Google Calendar
              </button>

              <button
                type="button"
                onClick={handleDownloadIcs}
                className="w-full inline-flex items-center justify-center gap-sm rounded-full bg-surface-card text-on-surface border border-outline px-lg py-md font-label text-label-md hover:bg-surface-subtle transition-colors duration-state-change"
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

            <p className="font-body text-body-sm text-on-surface-muted text-center">
              Notifications are delivered reliably by your calendar app — even when Sutra is closed.
            </p>
          </section>
        </>
      )}
    </>
  );
}
