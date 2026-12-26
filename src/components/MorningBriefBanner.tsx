"use client";

import { Loader2, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  type CaptureLanguage,
  formatDuration,
  getBriefPeriod,
} from "@/lib/format";
import { NoteRecord } from "@/types/note";

interface MorningBriefBannerProps {
  urgentTasks: NoteRecord[];
  language: CaptureLanguage;
  onLanguageChange: (lang: CaptureLanguage) => void;
  onError?: (msg: string) => void;
}

const BRIEF_LANG_OPTIONS: Array<{ key: CaptureLanguage; label: string; aria: string }> = [
  { key: "en-IN", label: "EN", aria: "English brief" },
  { key: "hi-IN", label: "हि", aria: "Hindi brief" },
  { key: "auto", label: "Hinglish", aria: "Hinglish brief" },
];

export function MorningBriefBanner({
  urgentTasks,
  language,
  onLanguageChange,
  onError,
}: MorningBriefBannerProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [cachedKey, setCachedKey] = useState<string>("");
  const [briefLabel, setBriefLabel] = useState<string>("DAILY BRIEF");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Sync label with user's local clock on mount (avoids SSR hydration mismatch)
  useEffect(() => {
    const updateLabel = () => setBriefLabel(getBriefPeriod(new Date().getHours()).label);
    updateLabel();
    const timer = setInterval(updateLabel, 60_000);
    return () => clearInterval(timer);
  }, []);

  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopRaf = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const syncProgressFrame = () => {
    const el = audioRef.current;
    const bar = progressBarRef.current;
    if (el && bar) {
      const effectiveDur =
        Number.isFinite(el.duration) && el.duration > 0 ? el.duration : durationSec;
      const pct = effectiveDur > 0 ? Math.min(100, (el.currentTime / effectiveDur) * 100) : 0;
      bar.style.transform = `scaleX(${pct / 100})`;
    }
  };

  useEffect(() => {
    if (!isPlaying) {
      stopRaf();
      return;
    }
    const tick = () => {
      syncProgressFrame();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => stopRaf();
  });

  const topThree = urgentTasks.slice(0, 3);
  const buildSignature = (lang: CaptureLanguage) =>
    `${briefLabel}|${lang}|${topThree.map((t) => `${t.id}:${t.updatedAt}`).join("|")}`;
  const taskSignature = buildSignature(language);

  useEffect(() => {
    return () => {
      stopRaf();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const generateAndPlay = async (lang: CaptureLanguage) => {
    setIsLoading(true);
    try {
      const localHour = new Date().getHours();
      const res = await fetch("/api/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tasks: topThree.map((t) => ({
            title: t.title,
            cleanText: t.cleanText,
            urgency: t.urgency,
          })),
          languageCode: lang,
          localHour,
        }),
      });

      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        durationEstimateSec?: number;
        error?: string;
      };

      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || "Could not generate brief audio.");
      }

      const binary = atob(data.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      const nextUrl = URL.createObjectURL(blob);
      setAudioUrl(nextUrl);
      setCachedKey(buildSignature(lang));
      setDurationSec(data.durationEstimateSec ?? 28);
      if (progressBarRef.current) progressBarRef.current.style.transform = "scaleX(0)";

      requestAnimationFrame(() => {
        const el = audioRef.current;
        if (!el) return;
        el.src = nextUrl;
        el.play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to play brief.";
      onError?.(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTogglePlay = async () => {
    // Pause if playing
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    // Resume cached brief if tasks & language haven't changed
    if (audioUrl && cachedKey === taskSignature && audioRef.current) {
      await audioRef.current.play().catch(() => {});
      setIsPlaying(true);
      return;
    }

    await generateAndPlay(language);
  };

  const handleSelectLanguage = (nextLang: CaptureLanguage) => {
    if (nextLang === language) return;
    const wasPlaying = isPlaying;
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
    if (progressBarRef.current) progressBarRef.current.style.transform = "scaleX(0)";
    onLanguageChange(nextLang);
    // Seamlessly re-synthesize in the new language if audio was actively playing
    if (wasPlaying) {
      void generateAndPlay(nextLang);
    }
  };

  const count = topThree.length;
  const heading =
    count === 0
      ? "Inbox Clear Today"
      : `${count} Urgent ${count === 1 ? "Task" : "Tasks"} Today`;

  return (
    <article className="relative overflow-hidden rounded-card bg-primary text-on-primary px-lg py-md flex items-center justify-between gap-md">
      <div className="flex flex-col gap-xs min-w-0">
        <div className="flex items-center gap-sm flex-wrap">
          <span className="font-mono text-mono-xs uppercase opacity-75">{briefLabel}</span>
          <div
            role="group"
            aria-label="Brief language"
            className="inline-flex items-center rounded-full bg-on-primary/10 p-0.5"
          >
            {BRIEF_LANG_OPTIONS.map((opt) => {
              const active = language === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={active}
                  aria-label={opt.aria}
                  disabled={isLoading}
                  onClick={() => handleSelectLanguage(opt.key)}
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] leading-none transition-colors duration-state-change disabled:opacity-60 ${
                    active
                      ? "bg-surface-card text-on-surface"
                      : "text-on-primary/70 hover:text-on-primary"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
        <p className="font-title text-title-md text-on-primary truncate">{heading}</p>
      </div>
      <footer>
        <button
          type="button"
          onClick={handleTogglePlay}
          disabled={isLoading}
          aria-label={isPlaying ? "Pause daily brief" : "Play daily brief"}
          className="inline-flex items-center gap-1.5 rounded-full bg-surface-card text-on-surface px-md py-xs font-mono text-mono-xs tabular-nums transition-transform duration-state-change active:scale-95 disabled:opacity-75"
        >
          {isLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" strokeWidth={0} />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" strokeWidth={0} />
          )}
          <span>{durationSec > 0 ? formatDuration(durationSec) : count > 0 ? "0:30" : "0:10"}</span>
        </button>
      </footer>
      {audioUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-on-primary/15"
        >
          <div
            ref={progressBarRef}
            style={{ transform: "scaleX(0)" }}
            className="h-full w-full origin-left bg-on-primary will-change-transform"
          />
        </div>
      )}
      <audio
        ref={audioRef}
        hidden
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDurationSec(Math.round(d));
        }}
        onEnded={() => {
          setIsPlaying(false);
          if (progressBarRef.current) progressBarRef.current.style.transform = "scaleX(0)";
        }}
        onPause={() => {
          setIsPlaying(false);
          syncProgressFrame();
        }}
      />
    </article>
  );
}
