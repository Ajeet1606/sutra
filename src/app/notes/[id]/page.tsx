"use client";

import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Pause,
  Pencil,
  Play,
  Share,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AiTraceDrawer } from "@/components/AiTraceDrawer";
import { ConfirmModal } from "@/components/ConfirmModal";
import { MarkdownContent } from "@/components/MarkdownContent";
import { ReminderPill } from "@/components/ReminderPill";
import { db } from "@/lib/db";
import { cancelPushReminder } from "@/lib/push";
import {
  formatDuration,
  formatFullTimestamp,
  getCategoryTagClasses,
  toggleMarkdownItemLine,
} from "@/lib/format";
import { MemoryTier, NoteCategory } from "@/types/note";

export default function NoteDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const noteId = params?.id ?? "";

  const note = useLiveQuery(() => (noteId ? db.notes.get(noteId) : undefined), [noteId]);

  const [viewMode, setViewMode] = useState<"clean" | "raw">("clean");
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [catMenuOpen, setCatMenuOpen] = useState(false);
  const [urgencyMenuOpen, setUrgencyMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [imageBlobUrl, setImageBlobUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const metaMenusRef = useRef<HTMLDivElement | null>(null);
  const trackFillRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!catMenuOpen && !urgencyMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (metaMenusRef.current && !metaMenusRef.current.contains(e.target as Node)) {
        setCatMenuOpen(false);
        setUrgencyMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCatMenuOpen(false);
        setUrgencyMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [catMenuOpen, urgencyMenuOpen]);
  const trackThumbRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const isSeekingRef = useRef(false);
  const lastSecRef = useRef(-1);

  const stopRaf = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const applyFraction = (fraction: number) => {
    const clamped = Math.max(0, Math.min(1, fraction));
    if (trackFillRef.current) {
      trackFillRef.current.style.transform = `scaleX(${clamped})`;
    }
    if (trackThumbRef.current) {
      trackThumbRef.current.style.left = `${clamped * 100}%`;
    }
  };

  const getEffectiveDuration = (el: HTMLAudioElement) => {
    if (Number.isFinite(el.duration) && el.duration > 0) return el.duration;
    if (audioDuration > 0) return audioDuration;
    return note?.audioDurationSec || 0;
  };

  // Drive playback scrubber smoothly at 60fps via requestAnimationFrame (no choppy 250ms jumps)
  useEffect(() => {
    if (!isPlaying) {
      stopRaf();
      return;
    }
    const tick = () => {
      const el = audioRef.current;
      if (el && !isSeekingRef.current) {
        const dur = getEffectiveDuration(el);
        const fraction = dur > 0 ? el.currentTime / dur : 0;
        applyFraction(fraction);
        const wholeSec = Math.floor(el.currentTime);
        if (wholeSec !== lastSecRef.current) {
          lastSecRef.current = wholeSec;
          setCurrentTimeSec(wholeSec);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => stopRaf();
  });

  useEffect(() => {
    if (!note?.audioBlob) {
      setAudioUrl(null);
      return;
    }
    const url = URL.createObjectURL(note.audioBlob);
    setAudioUrl(url);
    setIsPlaying(false);
    setCurrentTimeSec(0);
    lastSecRef.current = -1;
    applyFraction(0);
    return () => {
      stopRaf();
      URL.revokeObjectURL(url);
    };
  }, [note?.audioBlob]);

  useEffect(() => {
    if (!note?.imageBlob) {
      setImageBlobUrl(null);
      return;
    }
    const url = URL.createObjectURL(note.imageBlob);
    setImageBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [note?.imageBlob]);

  if (note === undefined) {
    return (
      <div className="min-h-screen flex flex-col max-w-[680px] mx-auto px-lg py-2xl">
        <p className="font-mono text-mono-xs uppercase text-on-surface-muted">Loading note…</p>
      </div>
    );
  }

  if (!note) {
    return (
      <div className="min-h-screen flex flex-col max-w-[680px] mx-auto px-lg py-2xl gap-lg">
        <Link
          href="/"
          className="inline-flex items-center gap-sm font-label text-label-md text-on-surface hover:opacity-75"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to inbox
        </Link>
        <div className="rounded-card bg-surface-card border border-outline p-2xl text-center">
          <p className="font-body text-body-md text-on-surface-muted">
            This note could not be found. It may have expired or been deleted.
          </p>
        </div>
      </div>
    );
  }

  const handleCopy = async () => {
    await navigator.clipboard.writeText(`# ${note.title}\n\n${note.cleanText}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShare = async () => {
    if (navigator.share) {
      await navigator
        .share({
          title: note.title,
          text: note.cleanText,
        })
        .catch(() => {});
    } else {
      await handleCopy();
    }
  };

  const handleDeleteConfirm = async () => {
    setDeleteModalOpen(false);
    if (
      note.pushMessageId &&
      (!note.pushScheduledAt || note.pushScheduledAt > Date.now())
    ) {
      void cancelPushReminder(note.pushMessageId);
    }
    await db.notes.delete(note.id);
    router.push("/");
  };

  const handleCategoryChange = async (cat: NoteCategory) => {
    await db.notes.update(note.id, { category: cat, updatedAt: Date.now() });
    setCatMenuOpen(false);
  };

  const handleUrgencyChange = async (nextUrgency: number) => {
    await db.notes.update(note.id, { urgency: nextUrgency, updatedAt: Date.now() });
    setUrgencyMenuOpen(false);
  };

  const handleTierChange = async (tier: MemoryTier) => {
    await db.notes.update(note.id, {
      memoryTier: tier,
      needsReview: false,
      tierConfidence: 1,
      updatedAt: Date.now(),
    });
  };

  const handleToggleChecklistLine = async (lineIndex: number, nextChecked: boolean) => {
    const nextText = toggleMarkdownItemLine(note.cleanText, lineIndex, nextChecked);
    await db.notes.update(note.id, {
      cleanText: nextText,
      updatedAt: Date.now(),
    });
  };

  const handleStartEdit = () => {
    setEditTitle(note.title);
    setEditBody(note.cleanText);
    setViewMode("clean");
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
  };

  const handleSaveEdit = async () => {
    const nextTitle = editTitle.trim();
    const nextBody = editBody.trim();
    if (!nextBody) return;
    setIsSavingEdit(true);
    try {
      await db.notes.update(note.id, {
        title: nextTitle || note.title,
        cleanText: nextBody,
        updatedAt: Date.now(),
      });
      setIsEditing(false);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleToggleAudio = async () => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      await el.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = audioRef.current;
    if (!el) return;
    const dur = getEffectiveDuration(el);
    if (dur <= 0) return;
    const fraction = Number(e.target.value) / 1000;
    el.currentTime = fraction * dur;
    applyFraction(fraction);
    const wholeSec = Math.floor(el.currentTime);
    lastSecRef.current = wholeSec;
    setCurrentTimeSec(wholeSec);
  };

  const displayImage = imageBlobUrl ?? note.imageUrl ?? null;
  const durationLabel = formatDuration(audioDuration || note.audioDurationSec || 0);

  return (
    <div className="min-h-screen flex flex-col max-w-[680px] mx-auto">
      {/* Top Contextual Bar */}
      <header className="sticky top-0 z-20 bg-surface px-lg py-md flex items-center justify-between border-b border-outline">
        <Link
          href="/"
          aria-label="Back to inbox"
          className="inline-flex items-center justify-center w-10 h-10 -ml-sm rounded-full text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
        >
          <ArrowLeft className="w-5 h-5" strokeWidth={1.75} />
        </Link>

        <div className="flex items-center gap-xs">
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy Markdown"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
          >
            {copied ? (
              <Check className="w-5 h-5 text-on-tag-idea" strokeWidth={1.75} />
            ) : (
              <Copy className="w-5 h-5" strokeWidth={1.75} />
            )}
          </button>
          <button
            type="button"
            onClick={handleShare}
            aria-label="Share note"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
          >
            <Share className="w-5 h-5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => setDeleteModalOpen(true)}
            aria-label="Delete note"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-recording hover:bg-surface-subtle transition-colors duration-state-change"
          >
            <Trash2 className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-lg py-lg flex flex-col gap-lg pb-3xl">
        {/* Metadata Strip */}
        <div className="flex items-center justify-between gap-sm flex-wrap relative">
          <div ref={metaMenusRef} className="flex items-center gap-sm flex-wrap">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setUrgencyMenuOpen(false);
                  setCatMenuOpen((prev) => !prev);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-sm py-xs font-label text-label-md ${getCategoryTagClasses(
                  note.category
                )}`}
              >
                <span>{note.category}</span>
                <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
              {catMenuOpen && (
                <div className="absolute left-0 top-full mt-1 z-30 rounded-md bg-surface-card border border-outline p-1 flex flex-col min-w-[140px]">
                  {(["Action Item", "Idea", "Reading", "Personal"] as NoteCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleCategoryChange(cat)}
                      className="text-left rounded-sm px-md py-xs font-label text-label-md text-on-surface hover:bg-surface-subtle transition-colors"
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setCatMenuOpen(false);
                  setUrgencyMenuOpen((prev) => !prev);
                }}
                aria-label="Edit urgency"
                aria-expanded={urgencyMenuOpen}
                className="inline-flex items-center gap-1 rounded-sm bg-surface-subtle text-on-surface-subtle px-sm py-xs font-mono text-mono-xs uppercase tabular-nums hover:bg-outline transition-colors duration-state-change"
              >
                <span>URGENCY {note.urgency}/5</span>
                <ChevronDown className="w-3 h-3" strokeWidth={1.75} />
              </button>
              {urgencyMenuOpen && (
                <div className="absolute left-0 top-full mt-1 z-30 rounded-md bg-surface-card border border-outline p-1 flex flex-col min-w-[152px]">
                  {[
                    { value: 1, label: "1/5 · None" },
                    { value: 2, label: "2/5 · Low" },
                    { value: 3, label: "3/5 · Moderate" },
                    { value: 4, label: "4/5 · High" },
                    { value: 5, label: "5/5 · Critical" },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => void handleUrgencyChange(opt.value)}
                      className={`text-left rounded-sm px-md py-xs font-mono text-mono-xs uppercase tabular-nums transition-colors ${
                        note.urgency === opt.value
                          ? "bg-primary text-on-primary"
                          : "text-on-surface hover:bg-surface-subtle"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <span className="font-mono text-mono-xs uppercase text-on-surface-muted tabular-nums">
            {formatFullTimestamp(note.createdAt)}
          </span>
        </div>

        {/* Memory Tier Selector & Calendar Reminder */}
        <div className="flex items-center justify-between gap-sm flex-wrap">
          <div className="flex items-center gap-sm flex-wrap">
            <span className="font-mono text-mono-xs uppercase text-on-surface-muted">MEMORY:</span>
            {(["ephemeral", "episodic", "evergreen"] as MemoryTier[]).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => handleTierChange(tier)}
                className={`rounded-full px-sm py-0.5 font-mono text-mono-xs uppercase border transition-colors duration-state-change ${
                  note.memoryTier === tier
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface-card text-on-surface-muted border-outline hover:text-on-surface"
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
          <ReminderPill note={note} allowAdd />
        </div>

        {/* View Mode Toggle (voice notes only — scan notes use collapsed extracted details drawer) */}
        {note.source === "voice" && note.rawTranscript && (
          <div
            role="tablist"
            aria-label="Note view mode"
            className="inline-flex self-start p-xs rounded-full bg-surface-subtle border border-outline gap-xs"
          >
            <button
              role="tab"
              aria-selected={viewMode === "clean"}
              type="button"
              onClick={() => setViewMode("clean")}
              className={`rounded-full px-md py-xs font-label text-label-md transition-colors duration-state-change ${
                viewMode === "clean"
                  ? "bg-primary text-on-primary"
                  : "bg-transparent text-on-surface-muted hover:text-on-surface"
              }`}
            >
              Clean Note
            </button>
            <button
              role="tab"
              aria-selected={viewMode === "raw"}
              type="button"
              onClick={() => setViewMode("raw")}
              className={`rounded-full px-md py-xs font-label text-label-md transition-colors duration-state-change ${
                viewMode === "raw"
                  ? "bg-primary text-on-primary"
                  : "bg-transparent text-on-surface-muted hover:text-on-surface"
              }`}
            >
              Raw Transcript
            </button>
          </div>
        )}

        {/* Clean Note Body */}
        {viewMode === "clean" ? (
          <article className="rounded-card bg-surface-card text-on-surface-card border border-outline p-lg flex flex-col gap-md">
            {isEditing ? (
              <div
                className="flex flex-col gap-md"
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    void handleSaveEdit();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    handleCancelEdit();
                  }
                }}
              >
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Note title"
                  aria-label="Note title"
                  className="w-full rounded-md bg-surface border border-outline px-md py-sm font-headline text-headline-md text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
                />
                <textarea
                  autoFocus
                  rows={Math.max(4, editBody.split("\n").length + 1)}
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  placeholder="Write your note (Markdown bullets and checklists supported)…"
                  aria-label="Note content"
                  className="w-full resize-y rounded-md bg-surface border border-outline p-md font-body text-body-md text-on-surface leading-relaxed placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
                />
                <div className="flex items-center justify-end gap-sm">
                  <button
                    type="button"
                    disabled={isSavingEdit}
                    onClick={handleCancelEdit}
                    className="inline-flex items-center justify-center rounded-full px-lg py-xs font-label text-label-md text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSavingEdit || !editBody.trim()}
                    onClick={() => void handleSaveEdit()}
                    className="inline-flex items-center justify-center rounded-full bg-primary text-on-primary px-lg py-xs font-label text-label-md hover:opacity-90 active:scale-[0.98] disabled:opacity-50 transition-all duration-state-change"
                  >
                    {isSavingEdit ? "Saving…" : "Save"}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-sm">
                  <h2 className="font-headline text-headline-md text-on-surface text-balance">
                    {note.title}
                  </h2>
                  <button
                    type="button"
                    onClick={handleStartEdit}
                    aria-label="Edit note"
                    className="inline-flex items-center justify-center w-8 h-8 -mt-1 -mr-1 rounded-full text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle shrink-0 transition-colors duration-state-change"
                  >
                    <Pencil className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
                <MarkdownContent
                  text={note.cleanText}
                  bulletsAsChecklist={
                    note.isActionable || note.category === "Action Item" || note.memoryTier === "ephemeral"
                  }
                  onToggleChecklistLine={handleToggleChecklistLine}
                />
              </>
            )}
          </article>
        ) : (
          <article className="rounded-card bg-surface-subtle text-on-surface-subtle border border-outline p-lg flex flex-col gap-sm">
            <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
              UNEDITED VERBATIM TRANSCRIPT
            </span>
            <p className="font-mono text-body-sm italic text-on-surface-subtle leading-relaxed text-pretty">
              “{note.rawTranscript}”
            </p>
          </article>
        )}

        {/* Collapsed Extracted Details Drawer (Scan Notes) */}
        {note.source === "scan" && note.rawTranscript && (
          <section className="rounded-card border border-outline bg-surface-card overflow-hidden">
            <button
              type="button"
              aria-expanded={detailsExpanded}
              onClick={() => setDetailsExpanded((prev) => !prev)}
              className="w-full px-lg py-md flex items-center justify-between gap-sm text-left hover:bg-surface-subtle transition-colors duration-state-change"
            >
              <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
                {detailsExpanded ? "Hide extracted details" : "Show extracted details"}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-on-surface-muted transition-transform duration-150 ${
                  detailsExpanded ? "rotate-180" : ""
                }`}
                strokeWidth={1.75}
              />
            </button>
            {detailsExpanded && (
              <div className="px-lg pb-lg pt-md border-t border-outline">
                <p className="font-mono text-body-sm text-on-surface-subtle whitespace-pre-wrap leading-relaxed text-pretty">
                  {note.rawTranscript}
                </p>
              </div>
            )}
          </section>
        )}

        {/* Scanned Image Preview */}
        {displayImage && (
          <article className="rounded-card bg-surface-card border border-outline p-lg flex flex-col gap-sm">
            <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
              ORIGINAL SCAN
            </span>
            <img
              src={displayImage}
              alt={note.title}
              className="w-full max-h-[420px] object-cover rounded-sm border border-outline"
            />
          </article>
        )}

        {/* Collapsed AI Trace Drawer */}
        <AiTraceDrawer note={note} />

        {/* Audio Playback Bar */}
        {note.source === "voice" && (
          <section
            aria-label="Original voice memo playback"
            className="rounded-card bg-surface-card border border-outline px-lg py-md flex items-center gap-md"
          >
            <button
              type="button"
              disabled={!audioUrl}
              onClick={handleToggleAudio}
              aria-label={isPlaying ? "Pause original voice memo" : "Play original voice memo"}
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-primary text-on-primary shrink-0 transition-transform duration-state-change active:scale-95 disabled:opacity-40"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" strokeWidth={0} />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={0} />
              )}
            </button>

            <div className="flex-1 flex flex-col gap-1">
              <div className="relative h-5 flex items-center">
                <div className="w-full h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                  <div
                    ref={trackFillRef}
                    style={{ transform: "scaleX(0)" }}
                    className="h-full w-full origin-left rounded-full bg-primary will-change-transform"
                  />
                </div>
                {audioUrl && (
                  <div
                    ref={trackThumbRef}
                    style={{ left: "0%" }}
                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-primary will-change-[left]"
                  />
                )}
                <input
                  type="range"
                  min={0}
                  max={1000}
                  step={1}
                  defaultValue={0}
                  onPointerDown={() => {
                    isSeekingRef.current = true;
                  }}
                  onPointerUp={() => {
                    isSeekingRef.current = false;
                  }}
                  onChange={handleScrub}
                  disabled={!audioUrl}
                  aria-label="Audio playback position"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                />
              </div>
              {!audioUrl && (
                <span className="font-mono text-[10px] uppercase text-on-surface-muted">
                  Sample note · record or run demo audio for playback
                </span>
              )}
            </div>

            <span className="font-mono text-mono-xs text-on-surface-muted tabular-nums shrink-0">
              {isPlaying || currentTimeSec > 0
                ? `${formatDuration(currentTimeSec)} / ${durationLabel}`
                : durationLabel}
            </span>

            {audioUrl && (
              <audio
                ref={audioRef}
                src={audioUrl}
                preload="metadata"
                hidden
                onLoadedMetadata={(e) => {
                  const el = e.currentTarget;
                  if (Number.isFinite(el.duration) && el.duration > 0) {
                    setAudioDuration(el.duration);
                  } else if (note.audioDurationSec) {
                    // Fallback immediately for MediaRecorder WebM blobs reporting Infinity duration
                    setAudioDuration(note.audioDurationSec);
                  }
                }}
                onDurationChange={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) setAudioDuration(d);
                }}
                onEnded={() => {
                  setIsPlaying(false);
                  stopRaf();
                  applyFraction(0);
                  lastSecRef.current = -1;
                  setCurrentTimeSec(0);
                }}
                onPause={() => {
                  setIsPlaying(false);
                  stopRaf();
                }}
              />
            )}
          </section>
        )}
      </main>

      <ConfirmModal
        open={deleteModalOpen}
        title="Delete note?"
        description="This note, along with any attached audio or scan, will be permanently removed from this device."
        confirmLabel="Delete"
        onConfirm={() => void handleDeleteConfirm()}
        onCancel={() => setDeleteModalOpen(false)}
      />
    </div>
  );
}
