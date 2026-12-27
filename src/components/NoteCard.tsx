"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, Keyboard, Mic } from "lucide-react";
import { MarkdownContent } from "@/components/MarkdownContent";
import { ReminderPill } from "@/components/ReminderPill";
import { db } from "@/lib/db";
import {
  formatRelativeTimestamp,
  getCategoryTagClasses,
  toggleMarkdownItemLine,
} from "@/lib/format";
import { MemoryTier, NoteRecord } from "@/types/note";

interface NoteCardProps {
  note: NoteRecord;
  onToggleDone: (note: NoteRecord, nextDone: boolean) => void;
  onConfirmTier: (noteId: string, tier: MemoryTier) => void;
}

export function NoteCard({ note, onToggleDone, onConfirmTier }: NoteCardProps) {
  const [blobThumbUrl, setBlobThumbUrl] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);

  useEffect(() => {
    if (!note.imageBlob) {
      setBlobThumbUrl(null);
      return;
    }
    const url = URL.createObjectURL(note.imageBlob);
    setBlobThumbUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [note.imageBlob]);

  const thumbSrc = blobThumbUrl ?? note.imageUrl ?? null;
  const isReadingScan = note.source === "scan" && note.category === "Reading" && Boolean(thumbSrc);
  const showPriorityBadge = note.urgency >= 4;

  const sourceLabel =
    note.source === "voice"
      ? "Voice · Cleaned"
      : note.source === "scan"
      ? "Scanned · Markdown"
      : "Typed · Auto-tagged";

  const SourceIcon =
    note.source === "voice" ? Mic : note.source === "scan" ? FileText : Keyboard;

  const isActionCard =
    note.isActionable || note.category === "Action Item" || note.memoryTier === "ephemeral";

  const handleToggleItemLine = async (lineIndex: number, nextChecked: boolean) => {
    const nextText = toggleMarkdownItemLine(note.cleanText, lineIndex, nextChecked);
    await db.notes.update(note.id, {
      cleanText: nextText,
      updatedAt: Date.now(),
    });
  };

  return (
    <article className="rounded-card bg-surface-card text-on-surface-card border border-outline p-lg flex flex-col gap-md hover:bg-surface-subtle transition-colors duration-state-change">
      <div className="flex flex-col gap-md">
        <Link href={`/notes/${note.id}`} className="flex flex-col gap-md">
          <header className="flex items-center justify-between gap-sm">
            <div className="flex items-center gap-sm flex-wrap">
              <span
                className={`inline-flex items-center rounded-full px-sm py-xs font-label text-label-md ${getCategoryTagClasses(
                  note.category
                )}`}
              >
                {note.category}
              </span>
              {showPriorityBadge && (
                <span className="inline-flex items-center rounded-sm bg-surface-subtle text-on-surface-subtle px-sm py-xs font-mono text-mono-xs uppercase">
                  HIGH PRIORITY
                </span>
              )}
              {note.memoryTier === "episodic" && !note.needsReview && (
                <span className="inline-flex items-center rounded-sm bg-surface-subtle text-on-surface-muted px-sm py-xs font-mono text-mono-xs uppercase">
                  HISTORY
                </span>
              )}
            </div>
            <span className="font-mono text-mono-xs uppercase text-on-surface-muted tabular-nums shrink-0">
              {formatRelativeTimestamp(note.createdAt)}
            </span>
          </header>

          {isReadingScan && thumbSrc && (
            <div className="grid grid-cols-[72px_1fr] gap-md items-start">
              <img
                src={thumbSrc}
                alt={note.title}
                className="w-[72px] h-[88px] object-cover rounded-sm border border-outline"
              />
              <blockquote className="font-body text-body-md text-on-surface-card text-pretty leading-relaxed">
                {note.cleanText}
              </blockquote>
            </div>
          )}
        </Link>

        {!(isReadingScan && thumbSrc) && (
          <div className={note.isDone ? "opacity-60 line-through" : ""}>
            {isActionCard ? (
              <MarkdownContent
                text={note.cleanText}
                compact
                bulletsAsChecklist
                onToggleChecklistLine={(lineIdx, checked) =>
                  void handleToggleItemLine(lineIdx, checked)
                }
              />
            ) : (
              <Link href={`/notes/${note.id}`} className="block">
                <MarkdownContent text={note.cleanText} compact />
              </Link>
            )}
          </div>
        )}
      </div>

      <footer className="flex items-center justify-between gap-sm pt-xs border-t border-outline flex-wrap">
        <div className="flex items-center gap-sm flex-wrap">
          <span className="inline-flex items-center gap-1.5 font-mono text-mono-xs uppercase text-on-surface-muted">
            <SourceIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
            {sourceLabel}
          </span>
          <ReminderPill note={note} />
        </div>

        <div className="flex items-center gap-sm">
          {note.needsReview && !reviewOpen && (
            <button
              type="button"
              onClick={() => setReviewOpen(true)}
              className="inline-flex items-center rounded-full bg-surface-subtle text-on-surface-subtle border border-outline px-sm py-xs font-mono text-mono-xs uppercase hover:bg-outline transition-colors duration-state-change"
            >
              Needs Review?
            </button>
          )}

          {note.needsReview && reviewOpen && (
            <div className="flex items-center gap-1">
              {(["ephemeral", "episodic", "evergreen"] as MemoryTier[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => {
                    onConfirmTier(note.id, tier);
                    setReviewOpen(false);
                  }}
                  className={`inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10px] uppercase border transition-colors duration-state-change ${
                    note.memoryTier === tier
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface-card text-on-surface-muted border-outline hover:text-on-surface"
                  }`}
                >
                  {tier === "ephemeral" ? "Task" : tier === "episodic" ? "Event" : "Keep"}
                </button>
              ))}
            </div>
          )}

          {(note.isActionable || note.category === "Action Item" || note.memoryTier === "ephemeral") && (
            <label className="inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={note.isDone}
                onChange={(e) => onToggleDone(note, e.target.checked)}
                aria-label={`Mark ${note.title} complete`}
                className="h-4 w-4 rounded-sm border border-outline accent-primary cursor-pointer"
              />
            </label>
          )}
        </div>
      </footer>
    </article>
  );
}
