"use client";

import { ChevronDown, Sparkles } from "lucide-react";
import { useState } from "react";
import { NoteRecord } from "@/types/note";

interface AiTraceDrawerProps {
  note: NoteRecord;
}

function countWords(text?: string): number {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function formatPct(score?: number): string | null {
  if (typeof score !== "number" || !Number.isFinite(score)) return null;
  return `${Math.round(Math.max(0, Math.min(1, score)) * 100)}%`;
}

export function AiTraceDrawer({ note }: AiTraceDrawerProps) {
  const [expanded, setExpanded] = useState(false);

  const rawWords = countWords(note.rawTranscript);
  const cleanWords = countWords(note.cleanText);
  const categoryPct = formatPct(note.categoryConfidence);
  const tierPct = formatPct(note.tierConfidence);
  const actionablePct = formatPct(note.actionableConfidence);
  const reminderPct = formatPct(note.reminderConfidence);
  const corrections = note.dictateCorrections ?? [];

  const rows: Array<{ model: string; modelId: string; detail: string }> = [];

  if (note.source === "voice") {
    const vocabNote =
      corrections.length > 0
        ? ` · ${corrections.length} vocab ${corrections.length === 1 ? "fix" : "fixes"} (${corrections
            .slice(0, 3)
            .map((c) => `${c.heard}→${c.wrote}`)
            .join(", ")})`
        : "";
    rows.push({
      model: "Sarvam Dictate",
      modelId: "dictate-v1",
      detail: `${rawWords > 0 ? `${rawWords} spoken words` : "Voice transcribed"}${vocabNote}`,
    });

    if (note.dictateRefined && rawWords > 0) {
      rows.push({
        model: "Sarvam 105B",
        modelId: "sarvam-105b",
        detail: `Refined ${rawWords} → ${cleanWords} words (fillers stripped, title extracted)`,
      });
    }
  } else if (note.source === "scan") {
    rows.push({
      model: "Sarvam Document AI",
      modelId: "parse",
      detail: rawWords > 0 ? `Extracted ${rawWords} words from image` : "OCR extracted to Markdown",
    });

    if (note.scanKind === "label") {
      rows.push({
        model: "Sarvam 105B",
        modelId: "sarvam-105b",
        detail: "Distilled label/caption into 1-line item + collapsed details",
      });
    }
  }

  const prismParts: string[] = [
    `${note.category}${categoryPct ? ` (${categoryPct})` : ""}`,
    `${note.memoryTier}${tierPct ? ` (${tierPct})` : ""}${
      note.needsReview ? " · <85% review" : ""
    }`,
    `Urgency ${note.urgency}/5`,
  ];
  if (actionablePct) {
    prismParts.push(`Actionable ${actionablePct}`);
  }
  if (reminderPct) {
    prismParts.push(`Reminder ${reminderPct}`);
  }

  rows.push({
    model: "Sarvam Prism",
    modelId: "sarvam-prism",
    detail: prismParts.join(" · "),
  });

  if (note.reminderAt) {
    rows.push({
      model: "Sarvam 105B",
      modelId: "sarvam-105b",
      detail: `Parsed reminder date/time${
        note.reminderTimeAssumed ? " (defaulted to 9:00 AM)" : ""
      }`,
    });
  }

  return (
    <section className="rounded-card border border-outline bg-surface-card overflow-hidden">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-lg py-md flex items-center justify-between gap-sm text-left hover:bg-surface-subtle transition-colors duration-state-change"
      >
        <span className="inline-flex items-center gap-1.5 font-mono text-mono-xs uppercase text-on-surface-muted">
          <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>{expanded ? "Hide AI trace" : "AI trace"}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-on-surface-muted transition-transform duration-150 ${
            expanded ? "rotate-180" : ""
          }`}
          strokeWidth={1.75}
        />
      </button>

      {expanded && (
        <ol className="px-lg pb-lg pt-md border-t border-outline flex flex-col">
          {rows.map((row, idx) => {
            const isLast = idx === rows.length - 1;
            return (
              <li key={idx} className="relative flex gap-md">
                {/* Vertical Timeline Track */}
                <div className="flex flex-col items-center shrink-0">
                  <span className="mt-1 inline-flex items-center justify-center w-4 h-4 rounded-full bg-surface-subtle border border-outline font-mono text-[9px] text-on-surface-subtle tabular-nums">
                    {idx + 1}
                  </span>
                  {!isLast && <span aria-hidden="true" className="w-px flex-1 bg-outline my-1" />}
                </div>

                {/* Step Content */}
                <div className={`flex flex-col gap-0.5 min-w-0 ${isLast ? "" : "pb-md"}`}>
                  <div className="flex items-center gap-sm flex-wrap">
                    <span className="font-label text-label-md text-on-surface">{row.model}</span>
                    <span className="inline-flex items-center rounded-sm bg-surface-subtle text-on-surface-muted px-1.5 py-0.5 font-mono text-[10px]">
                      {row.modelId}
                    </span>
                  </div>
                  <p className="font-mono text-mono-xs text-on-surface-muted leading-relaxed text-pretty">
                    {row.detail}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
