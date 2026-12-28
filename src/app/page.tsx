"use client";

import { useLiveQuery } from "dexie-react-hooks";
import {
  Camera,
  Info,
  Keyboard,
  Loader2,
  Mic,
  Settings,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ApiKeyBanner } from "@/components/ApiKeyBanner";
import { CameraCaptureModal } from "@/components/CameraCaptureModal";
import { HowItWorksSheet } from "@/components/HowItWorksSheet";
import { MorningBriefBanner } from "@/components/MorningBriefBanner";
import { NoteCard } from "@/components/NoteCard";
import { VoiceRecordingSheet } from "@/components/VoiceRecordingSheet";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import {
  db,
  isNoteVisibleInActiveInbox,
  pushNoteToToday,
  runMemoryGarbageCollector,
  toggleNoteDone,
} from "@/lib/db";
import { setPendingScanFile } from "@/lib/pendingScan";
import {
  processAndSaveTextNote,
  processAndSaveVoiceNote,
  runDemoHinglishVoicePipeline,
} from "@/lib/pipeline";
import { type CaptureLanguage, normalizeCaptureLanguage } from "@/lib/format";
import { normalizeBriefLanguage } from "@/lib/languages";
import { loadSettings, saveSettings } from "@/lib/settings";
import { MemoryTier, NoteRecord } from "@/types/note";

type FilterKey = "all" | "action" | "idea" | "reading" | "docs" | "history";

export default function HomeInboxPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [overdueNotes, setOverdueNotes] = useState<NoteRecord[]>([]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerText, setComposerText] = useState("");
  const [isSavingText, setIsSavingText] = useState(false);
  const [isDemoRunning, setIsDemoRunning] = useState(false);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [keepScreenAwake, setKeepScreenAwake] = useState(true);
  const [briefLanguage, setBriefLanguage] = useState<string>("en-IN");
  const [captureLanguage, setCaptureLanguage] = useState<CaptureLanguage>("auto");
  const [isMac, setIsMac] = useState(true);

  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const isStartingRecorderRef = useRef(false);
  const deepLinkHandledRef = useRef(false);
  const spaceHoldRef = useRef(false);
  const spaceStartAtRef = useRef(0);
  const releasePendingSaveRef = useRef(false);
  const sheetOpenRef = useRef(false);
  const isProcessingVoiceRef = useRef(false);
  const cameraModalOpenRef = useRef(false);

  const recorderRefCallback = useRef<() => void>(() => {});
  const recorder = useAudioRecorder(keepScreenAwake, {
    maxDurationSec: 30,
    onMaxDurationReached: () => {
      setToast("Reached 30s Dictate limit — saving your recording.");
      recorderRefCallback.current();
    },
  });

  useEffect(() => {
    const platform =
      (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
        ?.platform ||
      navigator.platform ||
      navigator.userAgent;
    setIsMac(/mac|iphone|ipad|ipod/i.test(platform));
  }, []);

  useEffect(() => {
    sheetOpenRef.current = sheetOpen;
  }, [sheetOpen]);

  useEffect(() => {
    isProcessingVoiceRef.current = isProcessingVoice;
  }, [isProcessingVoice]);

  useEffect(() => {
    cameraModalOpenRef.current = cameraModalOpen;
  }, [cameraModalOpen]);

  useEffect(() => {
    const settings = loadSettings();
    setKeepScreenAwake(settings.keepScreenAwake);
    setBriefLanguage(normalizeBriefLanguage(settings.briefLanguage));
    setCaptureLanguage(normalizeCaptureLanguage(settings.defaultLanguage));

    let active = true;
    (async () => {
      const { overdueNotes: overdue } = await runMemoryGarbageCollector();
      if (active) {
        setOverdueNotes(overdue);
        setReady(true);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Support PWA App Shortcuts & iOS Shortcuts deep links: /?capture=voice|scan|type
  useEffect(() => {
    if (deepLinkHandledRef.current || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const capture = params.get("capture")?.toLowerCase();
    if (!capture) return;
    deepLinkHandledRef.current = true;

    // Strip query param immediately so page reloads don't re-trigger the action
    const cleanUrl = window.location.pathname + window.location.hash;
    window.history.replaceState({}, "", cleanUrl);

    if (capture === "voice") {
      void handleOpenRecorder();
    } else if (capture === "scan") {
      setCameraModalOpen(true);
    } else if (capture === "type") {
      setComposerOpen(true);
    }
  });

  useEffect(() => {
    if (composerOpen) {
      composerInputRef.current?.focus();
    }
  }, [composerOpen]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const allNotes = useLiveQuery(
    () => db.notes.orderBy("createdAt").reverse().toArray(),
    [],
    [] as NoteRecord[]
  );

  const activeNotes = useMemo(
    () => allNotes.filter((n) => isNoteVisibleInActiveInbox(n)),
    [allNotes]
  );

  const historyNotes = useMemo(
    () => allNotes.filter((n) => n.memoryTier === "episodic" || n.memoryTier === "evergreen"),
    [allNotes]
  );

  const urgentTasks = useMemo(
    () =>
      activeNotes
        .filter((n) => !n.isDone && (n.isActionable || n.category === "Action Item"))
        .sort((a, b) => b.urgency - a.urgency || b.createdAt - a.createdAt),
    [activeNotes]
  );

  const filteredNotes = useMemo(() => {
    switch (filter) {
      case "action":
        return activeNotes.filter((n) => n.category === "Action Item");
      case "idea":
        return activeNotes.filter((n) => n.category === "Idea");
      case "reading":
        return activeNotes.filter((n) => n.category === "Reading");
      case "docs":
        return activeNotes.filter((n) => n.source === "scan" || n.isDoc);
      case "history":
        return historyNotes;
      default:
        return activeNotes;
    }
  }, [activeNotes, historyNotes, filter]);

  const handleToggleDone = async (note: NoteRecord, nextDone: boolean) => {
    await toggleNoteDone(note, nextDone);
    setOverdueNotes((prev) => prev.filter((item) => item.id !== note.id));
    if (note.memoryTier === "ephemeral" && nextDone) {
      setToast("Task cleared. Will permanently purge after 24 hours.");
    }
  };

  const handlePushToToday = async (noteId: string) => {
    await pushNoteToToday(noteId);
    setOverdueNotes((prev) => prev.filter((item) => item.id !== noteId));
    setToast("Moved to today.");
  };

  const handleConfirmTier = async (noteId: string, tier: MemoryTier) => {
    await db.notes.update(noteId, {
      memoryTier: tier,
      needsReview: false,
      tierConfidence: 1,
      updatedAt: Date.now(),
    });
  };

  const handleSaveQuickText = async () => {
    const trimmed = composerText.trim();
    if (!trimmed) return;
    setIsSavingText(true);
    try {
      await processAndSaveTextNote(trimmed);
      setComposerText("");
      setComposerOpen(false);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Failed to save and classify note.");
    } finally {
      setIsSavingText(false);
    }
  };

  const handleOpenRecorder = async () => {
    if (isStartingRecorderRef.current || isProcessingVoiceRef.current) return;
    isStartingRecorderRef.current = true;
    releasePendingSaveRef.current = false;
    recorder.clearError();
    setSheetOpen(true);
    const started = await recorder.startRecording();
    isStartingRecorderRef.current = false;

    if (started && releasePendingSaveRef.current) {
      releasePendingSaveRef.current = false;
      await handleStopAndSaveRecording();
    }
  };

  const handleCancelRecording = () => {
    spaceHoldRef.current = false;
    releasePendingSaveRef.current = false;
    recorder.cancelRecording();
    setSheetOpen(false);
  };

  const handleLanguageChange = (nextLang: CaptureLanguage) => {
    setCaptureLanguage(nextLang);
    const current = loadSettings();
    saveSettings({ ...current, defaultLanguage: nextLang });
  };

  const handleStopAndSaveRecording = async () => {
    const result = await recorder.stopRecording();
    if (!result) {
      setSheetOpen(false);
      return;
    }
    setIsProcessingVoice(true);
    try {
      const saved = await processAndSaveVoiceNote(
        result.blob,
        result.durationSec,
        result.mimeType,
        captureLanguage
      );
      setSheetOpen(false);
      router.push(`/notes/${saved.id}`);
    } catch (err) {
      setSheetOpen(false);
      setToast(err instanceof Error ? err.message : "Voice processing failed.");
    } finally {
      setIsProcessingVoice(false);
    }
  };
  recorderRefCallback.current = () => {
    void handleStopAndSaveRecording();
  };

  // Global desktop shortcuts (Mac & Windows/Linux):
  // Hold Space to speak (release to stop & file), or quick-tap Space to toggle;
  // ⌘K / Ctrl+K toggles Quick Type, Escape dismisses
  useEffect(() => {
    const isEditableTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target.isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      // ⌘K (Mac) or Ctrl+K (Windows/Linux) toggles Quick Type composer
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (sheetOpenRef.current || cameraModalOpenRef.current || isProcessingVoiceRef.current) {
          return;
        }
        setComposerOpen((prev) => !prev);
        return;
      }

      if (e.key === "Escape") {
        if (composerOpen) {
          setComposerOpen(false);
        } else if (sheetOpenRef.current && !isProcessingVoiceRef.current) {
          handleCancelRecording();
        }
        return;
      }

      // Space hold-to-speak (or quick tap to toggle) outside text inputs
      if (
        e.code === "Space" &&
        !e.repeat &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !isEditableTarget(e.target) &&
        !cameraModalOpenRef.current &&
        !isProcessingVoiceRef.current &&
        !composerOpen
      ) {
        e.preventDefault();
        if (sheetOpenRef.current) {
          void handleStopAndSaveRecording();
          return;
        }
        spaceHoldRef.current = true;
        spaceStartAtRef.current = Date.now();
        void handleOpenRecorder();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space" || !spaceHoldRef.current) return;
      e.preventDefault();
      spaceHoldRef.current = false;
      const heldMs = Date.now() - spaceStartAtRef.current;

      // Quick tap (< 300ms): keep recording sheet open hands-free
      if (heldMs < 300) return;

      if (isStartingRecorderRef.current) {
        releasePendingSaveRef.current = true;
        return;
      }

      void handleStopAndSaveRecording();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  });

  const handleScanFileChosen = (file: File) => {
    setPendingScanFile(file);
    router.push("/scan");
  };

  const handleRunDemoNote = async () => {
    setIsDemoRunning(true);
    try {
      const saved = await runDemoHinglishVoicePipeline();
      router.push(`/notes/${saved.id}`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Demo pipeline failed.");
    } finally {
      setIsDemoRunning(false);
    }
  };

  const filterTabs: Array<{ key: FilterKey; label: string }> = [
    { key: "all", label: `All (${activeNotes.length})` },
    { key: "action", label: "Action Items" },
    { key: "idea", label: "Ideas" },
    { key: "reading", label: "Reading" },
    { key: "docs", label: "Docs" },
    { key: "history", label: "History" },
  ];

  const primaryOverdue = overdueNotes[0];

  return (
    <div className="min-h-screen flex flex-col max-w-[680px] mx-auto relative">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-20 bg-surface px-lg py-md flex items-center justify-between border-b border-outline">
        <Link href="/" className="font-headline text-headline-lg text-on-surface tracking-tight">
          Sutra
        </Link>
        <div className="flex items-center gap-xs">
          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            aria-label="How Sutra works"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
          >
            <Info className="w-5 h-5" strokeWidth={1.75} />
          </button>
          <Link
            href="/ask"
            aria-label="Ask Notes"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
          >
            <Sparkles className="w-5 h-5" strokeWidth={1.75} />
          </Link>
          <Link
            href="/settings"
            aria-label="Settings"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
          >
            <Settings className="w-5 h-5" strokeWidth={1.75} />
          </Link>
        </div>
      </header>

      {/* Main Feed */}
      <main className="flex-1 px-lg pt-lg pb-32 flex flex-col gap-md">
        <ApiKeyBanner />

        {toast && (
          <div
            role="alert"
            className="rounded-card bg-surface-card border border-recording/40 px-lg py-md flex items-center justify-between gap-md"
          >
            <p className="font-body text-body-sm text-on-surface text-pretty">{toast}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss message"
              className="text-on-surface-muted hover:text-on-surface shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Morning Brief Banner */}
        <MorningBriefBanner
          urgentTasks={urgentTasks}
          language={briefLanguage}
          onError={(msg) => setToast(msg)}
        />

        {/* Overdue Ephemeral Task Prompt (Garbage Collector) */}
        {primaryOverdue && (
          <div className="rounded-card bg-surface-card border border-outline px-lg py-md flex flex-col gap-sm">
            <div className="flex items-center justify-between gap-sm">
              <span className="font-mono text-mono-xs uppercase text-on-tag-action">
                OVERDUE TASK · {overdueNotes.length > 1 ? `1 OF ${overdueNotes.length}` : "YESTERDAY"}
              </span>
            </div>
            <p className="font-body text-body-sm text-on-surface text-pretty">
              {primaryOverdue.title}
            </p>
            <div className="flex items-center gap-sm pt-xs">
              <button
                type="button"
                onClick={() => handleToggleDone(primaryOverdue, true)}
                className="inline-flex items-center rounded-full bg-primary text-on-primary px-md py-xs font-label text-label-md hover:opacity-90 transition-opacity duration-state-change"
              >
                Done (Clear)
              </button>
              <button
                type="button"
                onClick={() => handlePushToToday(primaryOverdue.id)}
                className="inline-flex items-center rounded-full bg-surface-subtle text-on-surface-subtle border border-outline px-md py-xs font-label text-label-md hover:bg-outline transition-colors duration-state-change"
              >
                Push to Today
              </button>
            </div>
          </div>
        )}

        {/* Horizontal Filter Chip Row */}
        <nav aria-label="Note categories" className="flex items-center gap-sm overflow-x-auto no-scrollbar py-xs">
          {filterTabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(tab.key)}
                className={`inline-flex items-center rounded-full px-md py-xs font-label text-label-md whitespace-nowrap transition-colors duration-state-change ${
                  active
                    ? "bg-primary text-on-primary"
                    : "bg-surface-card text-on-surface-muted border border-outline hover:text-on-surface hover:bg-surface-subtle"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Note Feed */}
        <section aria-label="Captured notes" className="flex flex-col gap-md">
          {!ready ? (
            <div className="rounded-card bg-surface-card border border-outline p-lg flex items-center justify-center py-2xl">
              <Loader2 className="w-5 h-5 animate-spin text-on-surface-muted" />
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="rounded-card bg-surface-card border border-outline p-xl flex flex-col items-center text-center gap-md">
              <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
                {filter === "all" && allNotes.length === 0
                  ? "ZERO-FRICTION AI NOTES"
                  : filter === "all"
                  ? "INBOX IS CLEAR"
                  : "NO NOTES IN THIS VIEW"}
              </span>

              {filter === "all" && allNotes.length === 0 ? (
                <>
                  <h2 className="font-headline text-headline-md text-on-surface text-balance max-w-[340px]">
                    Capture thoughts without folders or logins.
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-muted max-w-[360px] text-pretty">
                    Speak in English, Hindi, or Hinglish, scan notes or labels, or type raw text—Sutra cleans, auto-files, and keeps everything locally on your device.
                  </p>
                  <div className="w-full grid grid-cols-3 gap-sm pt-xs">
                    <div className="rounded-md bg-surface border border-outline px-sm py-md flex flex-col items-center gap-1">
                      <Mic className="w-4 h-4 text-on-surface" strokeWidth={1.75} />
                      <span className="font-label text-label-md text-on-surface">Speak</span>
                      <span className="font-mono text-[9px] uppercase text-on-surface-muted">
                        Cleaned
                      </span>
                    </div>
                    <div className="rounded-md bg-surface border border-outline px-sm py-md flex flex-col items-center gap-1">
                      <Camera className="w-4 h-4 text-on-surface" strokeWidth={1.75} />
                      <span className="font-label text-label-md text-on-surface">Scan</span>
                      <span className="font-mono text-[9px] uppercase text-on-surface-muted">
                        Distilled
                      </span>
                    </div>
                    <div className="rounded-md bg-surface border border-outline px-sm py-md flex flex-col items-center gap-1">
                      <Keyboard className="w-4 h-4 text-on-surface" strokeWidth={1.75} />
                      <span className="font-label text-label-md text-on-surface">Type</span>
                      <span className="font-mono text-[9px] uppercase text-on-surface-muted">
                        Auto-filed
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="font-body text-body-md text-on-surface-muted max-w-[300px] text-pretty">
                  Tap the mic button to speak in English, Hindi, or Hinglish—or test the real pipeline right away.
                </p>
              )}

              <button
                type="button"
                disabled={isDemoRunning}
                onClick={handleRunDemoNote}
                className="inline-flex items-center gap-sm rounded-full bg-primary text-on-primary px-lg py-sm font-label text-label-md hover:opacity-90 disabled:opacity-60 transition-opacity duration-state-change"
              >
                {isDemoRunning ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Volume2 className="w-4 h-4" strokeWidth={1.75} />
                )}
                Try Sample Hinglish Voice Note
              </button>

              {filter === "all" && allNotes.length === 0 && (
                <button
                  type="button"
                  onClick={() => setAboutOpen(true)}
                  className="font-mono text-[10px] uppercase text-on-surface-muted underline underline-offset-4 hover:text-on-surface transition-colors duration-state-change"
                >
                  How Sutra works
                </button>
              )}
            </div>
          ) : (
            filteredNotes.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                onToggleDone={handleToggleDone}
                onConfirmTier={handleConfirmTier}
              />
            ))
          )}
        </section>
      </main>

      {/* Inline Quick Type Composer */}
      {composerOpen && (
        <section
          aria-label="Quick type note"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[648px] z-30 rounded-card bg-surface-card border border-outline p-lg flex flex-col gap-md"
        >
          <div className="flex items-center justify-between gap-sm">
            <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
              QUICK NOTE · AUTO-TAG
            </span>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              aria-label="Close quick type"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <textarea
            ref={composerInputRef}
            rows={3}
            value={composerText}
            onChange={(e) => setComposerText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSaveQuickText();
              }
            }}
            placeholder="Type a thought, task, or reminder..."
            className="w-full resize-none rounded-md bg-surface border border-outline p-md font-body text-body-md text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
          />
          <div className="flex items-center justify-between gap-md">
            <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
              EN · HI · HINGLISH
            </span>
            <button
              type="button"
              disabled={isSavingText || !composerText.trim()}
              onClick={handleSaveQuickText}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary text-on-primary px-lg py-xs font-label text-label-md hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
            >
              {isSavingText && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Note
            </button>
          </div>
        </section>
      )}

      {/* Bottom Floating Capture Dock */}
      <div className="fixed bottom-xl left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-xs">
        <div className="flex items-center gap-md rounded-full bg-surface-card border border-outline px-md py-sm">
          <button
            type="button"
            onClick={() => setCameraModalOpen(true)}
            aria-label="Scan handwritten note or document"
            className="inline-flex items-center justify-center w-11 h-11 rounded-full text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
          >
            <Camera className="w-[22px] h-[22px]" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => void handleOpenRecorder()}
            aria-label="Tap to record voice note"
            className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-primary text-on-primary transition-transform duration-state-change hover:opacity-90 active:scale-95"
          >
            <Mic className="w-[26px] h-[26px]" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => setComposerOpen((prev) => !prev)}
            aria-label={isMac ? "Quick type note (⌘K)" : "Quick type note (Ctrl+K)"}
            aria-expanded={composerOpen}
            className={`inline-flex items-center justify-center w-11 h-11 rounded-full transition-colors duration-state-change ${
              composerOpen
                ? "bg-surface-subtle text-on-surface"
                : "text-on-surface hover:bg-surface-subtle"
            }`}
          >
            <Keyboard className="w-[22px] h-[22px]" strokeWidth={1.75} />
          </button>
        </div>

        <span className="hidden md:inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-on-surface-muted/80 select-none">
          <span>Hold Space to speak</span>
          <span>·</span>
          <span>{isMac ? "⌘K" : "Ctrl+K"} to type</span>
        </span>
      </div>

      {/* Active Voice Recording Bottom Sheet */}
      <VoiceRecordingSheet
        open={sheetOpen}
        isPaused={recorder.isPaused}
        elapsedSec={recorder.elapsedSec}
        levels={recorder.levels}
        language={captureLanguage}
        onLanguageChange={handleLanguageChange}
        isProcessing={isProcessingVoice}
        error={recorder.error}
        onCancel={handleCancelRecording}
        onStopAndSave={handleStopAndSaveRecording}
        onTogglePause={recorder.togglePause}
      />

      {/* Camera / Upload Source Modal */}
      <CameraCaptureModal
        open={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onFileSelected={handleScanFileChosen}
      />

      {/* How Sutra Works Info Sheet */}
      <HowItWorksSheet open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}
