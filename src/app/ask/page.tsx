"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, ArrowUp, Loader2, Mic, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ApiKeyBanner } from "@/components/ApiKeyBanner";
import { VoiceRecordingSheet } from "@/components/VoiceRecordingSheet";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import { db, isNoteEligibleForAskContext } from "@/lib/db";
import { formatRelativeTimestamp } from "@/lib/format";
import { dictateAudio } from "@/lib/pipeline";
import { loadSettings } from "@/lib/settings";
import { NoteRecord } from "@/types/note";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sourceCount?: number;
  error?: boolean;
}

const QUICK_PROMPTS = ["Recap recent events", "Key ideas & quotes", "What did I scan?"];

export default function AskYourNotesPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [query, setQuery] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [keepScreenAwake, setKeepScreenAwake] = useState(true);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const autoFinishRef = useRef<() => void>(() => {});
  const recorder = useAudioRecorder(keepScreenAwake, {
    maxDurationSec: 30,
    onMaxDurationReached: () => {
      autoFinishRef.current();
    },
  });

  useEffect(() => {
    setKeepScreenAwake(loadSettings().keepScreenAwake);
  }, []);

  const allNotes = useLiveQuery(
    () => db.notes.orderBy("createdAt").reverse().toArray(),
    [],
    [] as NoteRecord[]
  );

  // Strictly ONLY evergreen & episodic notes — ephemeral chores are excluded
  const eligibleNotes = useMemo(
    () => allNotes.filter((n) => isNoteEligibleForAskContext(n)),
    [allNotes]
  );

  // Map timestamp label -> noteId for clickable inline citations
  const citationMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const note of eligibleNotes) {
      map.set(formatRelativeTimestamp(note.createdAt).toUpperCase(), note.id);
    }
    return map;
  }, [eligibleNotes]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  const submitQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isStreaming) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmed,
    };
    const assistantId = crypto.randomUUID();
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      sourceCount: eligibleNotes.length,
    };

    setQuery("");
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setIsStreaming(true);

    try {
      const payloadNotes = eligibleNotes.map((n) => ({
        id: n.id,
        title: n.title,
        cleanText: n.cleanText,
        extractedDetails: n.source === "scan" ? n.rawTranscript : undefined,
        category: n.category,
        memoryTier: n.memoryTier,
        createdAt: n.createdAt,
        timestampLabel: formatRelativeTimestamp(n.createdAt),
      }));

      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed, notes: payloadNotes }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `Request failed (${res.status})`);
      }

      if (!res.body) {
        throw new Error("Empty response stream.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: accumulated } : m))
        );
      }

      if (!accumulated.trim()) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: "No matching details were found in your long-term notes." }
              : m
          )
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to query Sarvam 105B.";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId ? { ...m, content: message, error: true } : m
        )
      );
    } finally {
      setIsStreaming(false);
    }
  };

  const renderWithCitations = (text: string) => {
    const parts = text.split(/(\[Note\s*·\s*[^\]]+\])/gi);
    return parts.map((part, idx) => {
      const match = part.match(/^\[Note\s*·\s*([^\]]+)\]$/i);
      if (!match) return <span key={idx}>{part}</span>;
      const label = match[1].trim();
      const noteId = citationMap.get(label.toUpperCase());
      const badgeClass =
        "inline-flex items-center rounded-full bg-surface-subtle text-on-surface-subtle border border-outline px-sm py-0.5 font-mono text-mono-xs uppercase align-middle mx-0.5 hover:bg-outline transition-colors duration-state-change";
      if (noteId) {
        return (
          <Link key={idx} href={`/notes/${noteId}`} className={badgeClass}>
            Note · {label}
          </Link>
        );
      }
      return (
        <span key={idx} className={badgeClass}>
          Note · {label}
        </span>
      );
    });
  };

  const handleVoiceQuery = async () => {
    recorder.clearError();
    setSheetOpen(true);
    await recorder.startRecording();
  };

  const handleFinishVoiceQuery = async () => {
    const recorded = await recorder.stopRecording();
    if (!recorded) {
      setSheetOpen(false);
      return;
    }
    setIsTranscribing(true);
    try {
      const ext = recorded.mimeType.includes("mp4") ? "m4a" : "webm";
      const res = await dictateAudio(
        recorded.blob,
        `query.${ext}`,
        undefined,
        recorded.durationSec
      );
      const spoken = res.cleanText || res.rawTranscript;
      setSheetOpen(false);
      if (spoken) {
        void submitQuestion(spoken);
      }
    } catch {
      setSheetOpen(false);
    } finally {
      setIsTranscribing(false);
    }
  };
  autoFinishRef.current = () => {
    void handleFinishVoiceQuery();
  };

  return (
    <div className="min-h-screen flex flex-col max-w-[680px] mx-auto">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-surface px-lg py-md flex items-center gap-sm border-b border-outline">
        <Link
          href="/"
          aria-label="Back to inbox"
          className="inline-flex items-center justify-center w-10 h-10 -ml-sm rounded-full text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
        >
          <ArrowLeft className="w-5 h-5" strokeWidth={1.75} />
        </Link>
        <h1 className="font-title text-title-md text-on-surface">Ask Your Notes</h1>
      </header>

      {/* Conversation Thread */}
      <main className="flex-1 px-lg py-lg flex flex-col gap-lg pb-36">
        <ApiKeyBanner />

        {messages.length === 0 ? (
          <div className="rounded-card bg-surface-card border border-outline p-lg flex flex-col gap-sm">
            <div className="flex items-center gap-1.5 text-on-surface-muted">
              <Sparkles className="w-4 h-4" strokeWidth={1.75} />
              <span className="font-mono text-mono-xs uppercase">
                SARVAM 105B · {eligibleNotes.length} LONG-TERM{" "}
                {eligibleNotes.length === 1 ? "SOURCE" : "SOURCES"}
              </span>
            </div>
            <p className="font-body text-body-md text-on-surface text-pretty">
              Ask questions across your evergreen ideas, reading highlights, and episodic history. Short-lived ephemeral chores are automatically excluded to keep recall calm and sharp.
            </p>
          </div>
        ) : (
          messages.map((msg) =>
            msg.role === "user" ? (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-card bg-primary text-on-primary px-lg py-md">
                  <p className="font-body text-body-md text-on-primary text-pretty">{msg.content}</p>
                </div>
              </div>
            ) : (
              <article
                key={msg.id}
                className={`rounded-card border p-lg flex flex-col gap-md ${
                  msg.error
                    ? "bg-surface-card border-recording/40 text-recording"
                    : "bg-surface-card border-outline text-on-surface-card"
                }`}
              >
                <div className="flex items-center gap-1.5 text-on-surface-muted">
                  <Sparkles className="w-4 h-4" strokeWidth={1.75} />
                  <span className="font-mono text-mono-xs uppercase">
                    SYNTHESIS · {msg.sourceCount ?? eligibleNotes.length}{" "}
                    {(msg.sourceCount ?? eligibleNotes.length) === 1 ? "SOURCE" : "SOURCES"}
                  </span>
                </div>

                {msg.content ? (
                  <p className="font-body text-body-md text-pretty leading-relaxed whitespace-pre-wrap">
                    {msg.error ? msg.content : renderWithCitations(msg.content)}
                  </p>
                ) : (
                  <div className="flex items-center gap-sm text-on-surface-muted">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="font-body text-body-sm">Thinking across your notes…</span>
                  </div>
                )}
              </article>
            )
          )
        )}
        <div ref={endRef} />
      </main>

      {/* Bottom Quick Prompts & Input Bar */}
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[680px] z-20 bg-surface border-t border-outline px-lg pt-sm pb-lg flex flex-col gap-sm">
        {/* Quick Prompt Chips */}
        <div className="flex items-center gap-sm overflow-x-auto no-scrollbar">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => {
                setQuery(prompt);
                inputRef.current?.focus();
              }}
              className="inline-flex items-center rounded-full bg-surface-card text-on-surface border border-outline px-md py-xs font-label text-label-md whitespace-nowrap hover:bg-surface-subtle transition-colors duration-state-change"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Input Pill */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(query);
          }}
          className="flex items-center gap-xs rounded-full bg-surface-card border border-outline pl-lg pr-xs py-xs"
        >
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              eligibleNotes.length === 0
                ? "Add evergreen or episodic notes to search..."
                : `Ask anything across ${eligibleNotes.length} ${
                    eligibleNotes.length === 1 ? "note" : "notes"
                  }...`
            }
            className="flex-1 border-0 bg-transparent p-0 font-body text-body-md text-on-surface placeholder:text-on-surface-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={handleVoiceQuery}
            aria-label="Voice query"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
          >
            <Mic className="w-5 h-5" strokeWidth={1.75} />
          </button>
          <button
            type="submit"
            disabled={isStreaming || !query.trim()}
            aria-label="Send question"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-primary text-on-primary transition-transform duration-state-change active:scale-95 disabled:opacity-40"
          >
            <ArrowUp className="w-[18px] h-[18px]" strokeWidth={2} />
          </button>
        </form>
      </div>

      <VoiceRecordingSheet
        open={sheetOpen}
        isPaused={recorder.isPaused}
        elapsedSec={recorder.elapsedSec}
        levels={recorder.levels}
        languageLabel="Voice Query"
        isProcessing={isTranscribing}
        error={recorder.error}
        onCancel={() => {
          recorder.cancelRecording();
          setSheetOpen(false);
        }}
        onStopAndSave={handleFinishVoiceQuery}
        onTogglePause={recorder.togglePause}
      />
    </div>
  );
}
