"use client";

import { ArrowLeft, Camera, ChevronDown, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CameraCaptureModal } from "@/components/CameraCaptureModal";
import { MarkdownContent } from "@/components/MarkdownContent";
import { db } from "@/lib/db";
import { deriveTitleFromText } from "@/lib/format";
import {
  clearPendingScanFile,
  getPendingScanFile,
  markPendingScanStarted,
} from "@/lib/pendingScan";
import { classifyText, distillScanMarkdown, scanDocumentImage } from "@/lib/pipeline";
import { LabelIntent, MemoryTier, NoteCategory, NoteRecord, ScanKind } from "@/types/note";

const DEFAULT_SAMPLE_MD = "";

function formatShortDate(ts = Date.now()): string {
  return new Date(ts).toLocaleDateString([], { month: "short", day: "numeric" });
}

function buildIntentCopy(intent: LabelIntent, label: string): {
  title: string;
  cleanText: string;
  category: NoteCategory;
  memoryTier: MemoryTier;
  isActionable: boolean;
  urgency: number;
} {
  const cleanLabel = label.trim() || "Scanned item";
  if (intent === "buy") {
    const text = `Buy ${cleanLabel}`;
    return {
      title: text,
      cleanText: text,
      category: "Action Item",
      memoryTier: "ephemeral",
      isActionable: true,
      urgency: 3,
    };
  }
  if (intent === "take") {
    const text = `Take ${cleanLabel}`;
    return {
      title: text,
      cleanText: text,
      category: "Action Item",
      memoryTier: "ephemeral",
      isActionable: true,
      urgency: 4,
    };
  }
  const text = `Used ${cleanLabel} — ${formatShortDate()}`;
  return {
    title: `Used ${cleanLabel}`,
    cleanText: text,
    category: "Personal",
    memoryTier: "episodic",
    isActionable: false,
    urgency: 1,
  };
}

export default function ScanPreviewPage() {
  const router = useRouter();

  const [mode, setMode] = useState<"md" | "photo">("md");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [previewFailed, setPreviewFailed] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  const [markdown, setMarkdown] = useState<string>(DEFAULT_SAMPLE_MD);
  const [rawOcr, setRawOcr] = useState<string>("");
  const [detailsSummary, setDetailsSummary] = useState<string>("");
  const [scanKind, setScanKind] = useState<ScanKind>("document");
  const [itemLabel, setItemLabel] = useState<string>("");
  const [selectedIntent, setSelectedIntent] = useState<LabelIntent | null>(null);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [usingFullOcr, setUsingFullOcr] = useState(false);

  const [pageCount, setPageCount] = useState<number>(1);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStage, setScanStage] = useState<string>("PARSING WITH SARVAM DOCUMENT AI…");
  const [isSaving, setIsSaving] = useState(false);
  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOcrVerified, setIsOcrVerified] = useState(false);

  const [category, setCategory] = useState<NoteCategory>("Action Item");
  const [categoryConfidence, setCategoryConfidence] = useState<number>(0.94);
  const [memoryTier, setMemoryTier] = useState<MemoryTier>("ephemeral");
  const [tierConfidence, setTierConfidence] = useState<number>(0.9);
  const [isActionable, setIsActionable] = useState<boolean>(true);
  const [urgency, setUrgency] = useState<number>(4);
  const [needsReview, setNeedsReview] = useState<boolean>(false);

  const applyIntent = useCallback(
    (intent: LabelIntent, labelOverride?: string) => {
      const targetLabel = labelOverride ?? itemLabel;
      const mapped = buildIntentCopy(intent, targetLabel);
      setSelectedIntent(intent);
      setUsingFullOcr(false);
      setMarkdown(mapped.cleanText);
      setCategory(mapped.category);
      setMemoryTier(mapped.memoryTier);
      setIsActionable(mapped.isActionable);
      setUrgency(mapped.urgency);
      setCategoryConfidence(1);
      setTierConfidence(1);
      setNeedsReview(false);
    },
    [itemLabel]
  );

  const runScanPipeline = useCallback(async (file: File) => {
    setError(null);
    setIsScanning(true);
    setScanStage("PARSING WITH SARVAM DOCUMENT AI…");
    setIsOcrVerified(false);
    setDetailsExpanded(false);
    setUsingFullOcr(false);
    setSelectedIntent(null);
    setItemLabel("");
    setDetailsSummary("");
    setRawOcr("");

    try {
      const scanRes = await scanDocumentImage(file);
      const extracted = scanRes.extractedMarkdown;
      setRawOcr(extracted);
      setPageCount(scanRes.pageCount || 1);
      setIsOcrVerified(true);

      // Distill dense packaging/medicine labels into a crisp 1-line note via Sarvam 105B
      setScanStage("DISTILLING KEY DETAILS…");
      let distilledText = extracted;
      let detectedKind: ScanKind = "document";
      let detectedLabel = "";
      let detectedDetails = "";

      try {
        const distilled = await distillScanMarkdown(extracted);
        detectedKind = distilled.kind;
        detectedLabel = distilled.itemLabel;
        detectedDetails = distilled.detailsSummary;
        distilledText = distilled.cleanMarkdown || extracted;
      } catch (distillErr) {
        const msg =
          distillErr instanceof Error ? distillErr.message : "Could not distill scan text.";
        setError(`Showing raw OCR (distillation skipped: ${msg})`);
      }

      setScanKind(detectedKind);
      setItemLabel(detectedLabel);
      setDetailsSummary(detectedDetails);

      if (detectedKind === "label" && detectedLabel) {
        // Default to crisp 1-line Action Item (no paragraph clutter)
        setMarkdown(detectedLabel);
        setCategory("Action Item");
        setMemoryTier("ephemeral");
        setIsActionable(true);
        setUrgency(4);
        setCategoryConfidence(0.95);
        setTierConfidence(0.92);
        setNeedsReview(false);
      } else {
        setMarkdown(distilledText);
        const cls = await classifyText(distilledText, "scan");
        setCategory(cls.category);
        setCategoryConfidence(cls.categoryConfidence);
        setMemoryTier(cls.memoryTier);
        setTierConfidence(cls.tierConfidence);
        setIsActionable(cls.isActionable);
        setUrgency(cls.urgency);
        setNeedsReview(cls.needsReview);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to scan document.");
    } finally {
      setIsScanning(false);
    }
  }, []);

  // Safely consume pending scan file even under React 19 Strict Mode double-mount
  useEffect(() => {
    const existing = getPendingScanFile();
    if (existing) {
      setImageFile(existing);
    }
    const fileToScan = markPendingScanStarted();
    if (fileToScan) {
      void runScanPipeline(fileToScan);
    }
  }, [runScanPipeline]);

  // Manage object URL lifecycle independently so Strict Mode never revokes an active preview URL
  useEffect(() => {
    setPreviewFailed(false);
    if (!imageFile) {
      setPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [imageFile]);

  const handleNewFile = (file: File) => {
    clearPendingScanFile();
    setImageFile(file);
    setMode("md");
    void runScanPipeline(file);
  };

  const handleToggleChecklistLine = (lineIndex: number, nextChecked: boolean) => {
    const lines = markdown.split("\n");
    const target = lines[lineIndex];
    if (!target) return;
    lines[lineIndex] = target.replace(/^([-*•]\s*)\[[ xX]\]/, `$1[${nextChecked ? "x" : " "}]`);
    setMarkdown(lines.join("\n"));
  };

  const handleUseFullOcr = () => {
    if (!rawOcr) return;
    setUsingFullOcr(true);
    setSelectedIntent(null);
    setMarkdown(rawOcr);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const now = Date.now();
      const storedDetails = detailsSummary
        ? `${detailsSummary}${rawOcr ? `\n\n---\n\n${rawOcr}` : ""}`
        : rawOcr || undefined;

      const resolvedTitle =
        scanKind === "label" && itemLabel && !usingFullOcr
          ? selectedIntent
            ? buildIntentCopy(selectedIntent, itemLabel).title
            : itemLabel
          : deriveTitleFromText(markdown, "Scanned Note");

      const note: NoteRecord = {
        id: crypto.randomUUID(),
        createdAt: now,
        updatedAt: now,
        source: "scan",
        title: resolvedTitle,
        cleanText: markdown.trim(),
        rawTranscript: storedDetails,
        category,
        categoryConfidence,
        memoryTier,
        tierConfidence,
        isActionable,
        urgency,
        needsReview,
        isDone: false,
        imageBlob: imageFile ?? undefined,
        isDoc: true,
        scanKind,
        itemLabel: itemLabel || undefined,
      };
      await db.notes.put(note);
      clearPendingScanFile();
      router.push(`/notes/${note.id}`);
    } finally {
      setIsSaving(false);
    }
  };

  const confidencePct = Math.round(categoryConfidence * 100);
  const hasExtraDetails = Boolean(detailsSummary || (rawOcr && rawOcr.trim() !== markdown.trim()));
  const showIntentChips = !isScanning && scanKind === "label" && Boolean(itemLabel);

  const intentOptions: Array<{ key: LabelIntent; label: string; hint: string }> = [
    { key: "buy", label: "Buy / Refill", hint: "Ephemeral" },
    { key: "take", label: "Take Today", hint: "Ephemeral" },
    { key: "log", label: "Log History", hint: "Episodic" },
  ];

  return (
    <div className="min-h-screen flex flex-col max-w-[680px] mx-auto">
      {/* Top Contextual Bar */}
      <header className="sticky top-0 z-20 bg-surface px-lg py-md flex items-center justify-between border-b border-outline">
        <Link
          href="/"
          onClick={() => clearPendingScanFile()}
          aria-label="Back to inbox"
          className="inline-flex items-center justify-center w-10 h-10 -ml-sm rounded-full text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
        >
          <ArrowLeft className="w-5 h-5" strokeWidth={1.75} />
        </Link>

        <h1 className="font-title text-title-md text-on-surface">Scan Preview</h1>

        <button
          type="button"
          disabled={isScanning || isSaving || !markdown.trim()}
          onClick={handleSave}
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary text-on-primary px-lg py-xs font-label text-label-md transition-colors duration-state-change hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
        >
          {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Save Note
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-lg py-lg flex flex-col gap-lg">
        {/* Segmented Control */}
        <div
          role="tablist"
          aria-label="Preview mode"
          className="grid grid-cols-2 gap-xs p-xs rounded-md bg-surface-subtle border border-outline"
        >
          <button
            role="tab"
            aria-selected={mode === "md"}
            type="button"
            onClick={() => setMode("md")}
            className={`rounded-sm px-md py-sm font-label text-label-md transition-colors duration-state-change ${
              mode === "md"
                ? "bg-surface-card text-on-surface border border-outline"
                : "bg-transparent text-on-surface-muted hover:text-on-surface"
            }`}
          >
            {scanKind === "label" ? "Clean Note" : "Extracted Markdown"}
          </button>
          <button
            role="tab"
            aria-selected={mode === "photo"}
            type="button"
            onClick={() => setMode("photo")}
            className={`rounded-sm px-md py-sm font-label text-label-md transition-colors duration-state-change ${
              mode === "photo"
                ? "bg-surface-card text-on-surface border border-outline"
                : "bg-transparent text-on-surface-muted hover:text-on-surface"
            }`}
          >
            Original Photo
          </button>
        </div>

        {error && (
          <div className="rounded-card bg-surface-card border border-recording/40 px-lg py-md">
            <p className="font-body text-body-sm text-recording text-pretty">{error}</p>
          </div>
        )}

        {/* Extracted / Clean Note Panel */}
        {mode === "md" && (
          <article className="flex-1 rounded-card bg-surface-card text-on-surface-card border border-outline p-lg flex flex-col gap-lg">
            <div className="flex items-center justify-between border-b border-outline pb-sm">
              <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
                {isScanning
                  ? scanStage
                  : scanKind === "label" && !usingFullOcr
                  ? "DETECTED ITEM · 1-LINE ACTION"
                  : isOcrVerified
                  ? "MARKDOWN · OCR VERIFIED"
                  : "MARKDOWN · DRAFT"}
              </span>
              <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
                {pageCount} {pageCount === 1 ? "PAGE" : "PAGES"}
              </span>
            </div>

            {isScanning ? (
              <div className="flex-1 flex flex-col items-center justify-center py-3xl gap-md text-on-surface-muted">
                <Loader2 className="w-6 h-6 animate-spin" />
                <p className="font-body text-body-sm text-center">
                  Reading photo and distilling it into a clean note…
                </p>
              </div>
            ) : !markdown.trim() ? (
              <div className="flex-1 flex flex-col items-center justify-center py-3xl gap-md text-on-surface-muted text-center">
                <p className="font-body text-body-sm max-w-[280px] text-pretty">
                  Snap a handwritten note, book page, receipt, or medicine box to extract clean Markdown.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-lg">
                {/* Crisp 1-line card body or structured Markdown */}
                {scanKind === "label" && !usingFullOcr ? (
                  <p className="font-headline text-headline-lg text-on-surface text-balance">
                    {markdown}
                  </p>
                ) : (
                  <MarkdownContent
                    text={markdown}
                    onToggleChecklistLine={handleToggleChecklistLine}
                  />
                )}

                {/* 1-Tap Intent Chips (No Typing) */}
                {showIntentChips && (
                  <div className="flex flex-col gap-xs pt-xs border-t border-outline">
                    <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
                      Lock in intent
                    </span>
                    <div className="flex items-center gap-sm flex-wrap pt-xs">
                      {intentOptions.map((opt) => {
                        const active = selectedIntent === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            aria-pressed={active}
                            onClick={() => applyIntent(opt.key)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-md py-xs font-label text-label-md border transition-colors duration-state-change ${
                              active
                                ? "bg-primary text-on-primary border-primary"
                                : "bg-surface text-on-surface border-outline hover:bg-surface-subtle"
                            }`}
                          >
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Collapsed Drawer for Dosage / Expiry / Raw OCR Details */}
                {hasExtraDetails && (
                  <div className="rounded-md border border-outline bg-surface overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={detailsExpanded}
                      onClick={() => setDetailsExpanded((prev) => !prev)}
                      className="w-full px-md py-sm flex items-center justify-between gap-sm text-left hover:bg-surface-subtle transition-colors duration-state-change"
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
                      <div className="px-md pb-md pt-xs border-t border-outline flex flex-col gap-md">
                        {detailsSummary && (
                          <div className="flex flex-col gap-xs">
                            <span className="font-mono text-[10px] uppercase text-on-surface-muted">
                              Key details
                            </span>
                            <p className="font-body text-body-sm text-on-surface whitespace-pre-wrap text-pretty">
                              {detailsSummary}
                            </p>
                          </div>
                        )}

                        {rawOcr && (
                          <div className="flex flex-col gap-xs">
                            <div className="flex items-center justify-between gap-sm">
                              <span className="font-mono text-[10px] uppercase text-on-surface-muted">
                                Raw OCR
                              </span>
                              {!usingFullOcr && scanKind === "label" && (
                                <button
                                  type="button"
                                  onClick={handleUseFullOcr}
                                  className="font-mono text-[10px] uppercase text-on-surface underline underline-offset-2 hover:opacity-75"
                                >
                                  Use full OCR instead
                                </button>
                              )}
                            </div>
                            <p className="font-mono text-body-sm text-on-surface-subtle whitespace-pre-wrap leading-relaxed text-pretty">
                              {rawOcr}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </article>
        )}

        {/* Original Photo Panel */}
        {mode === "photo" && (
          <article className="flex-1 rounded-card bg-surface-card text-on-surface-card border border-outline p-lg flex flex-col gap-md">
            <div className="flex items-center justify-between border-b border-outline pb-sm">
              <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
                ORIGINAL CAPTURE
              </span>
              <button
                type="button"
                onClick={() => setCameraModalOpen(true)}
                className="inline-flex items-center gap-1 font-mono text-mono-xs uppercase text-on-surface hover:opacity-75"
              >
                <Camera className="w-3.5 h-3.5" strokeWidth={1.75} />
                Retake
              </button>
            </div>

            {!previewUrl ? (
              <div className="rounded-sm bg-surface border border-outline p-2xl flex flex-col items-center text-center gap-sm">
                <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
                  NO PHOTO YET
                </span>
                <p className="font-body text-body-sm text-on-surface-muted max-w-[300px] text-pretty">
                  Tap below to capture with your camera or choose an existing image.
                </p>
              </div>
            ) : previewFailed ? (
              <div className="rounded-sm bg-surface border border-outline p-2xl flex flex-col items-center text-center gap-sm">
                <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
                  PREVIEW UNAVAILABLE
                </span>
                <p className="font-body text-body-sm text-on-surface-muted max-w-[340px] text-pretty">
                  {imageFile?.name
                    ? `This browser cannot preview “${imageFile.name}” directly (for example HEIC in Chrome). OCR still ran cleanly—try JPG/PNG or capture live with the camera.`
                    : "Could not render this image preview. Try capturing live or choosing a JPG/PNG file."}
                </p>
              </div>
            ) : (
              <img
                key={previewUrl}
                src={previewUrl}
                alt="Scanned notebook or document page"
                onError={() => setPreviewFailed(true)}
                className="w-full max-h-[520px] object-contain rounded-sm border border-outline bg-surface"
              />
            )}
          </article>
        )}

        {!imageFile && !isScanning && (
          <button
            type="button"
            onClick={() => setCameraModalOpen(true)}
            className="w-full inline-flex items-center justify-center gap-sm rounded-md bg-surface-card text-on-surface-card border border-outline px-lg py-md font-label text-label-md hover:bg-surface-subtle transition-colors duration-state-change"
          >
            <Camera className="w-[18px] h-[18px]" strokeWidth={1.75} />
            Scan Handwritten Page or Book
          </button>
        )}
      </main>

      {/* Inline Metadata Edit Panel */}
      {isEditingMeta && (
        <div className="sticky bottom-14 z-20 bg-surface-card border-t border-outline px-lg py-md flex flex-col gap-md">
          <div className="flex items-center gap-sm flex-wrap">
            <span className="font-mono text-mono-xs uppercase text-on-surface-muted w-full">
              Category
            </span>
            {(["Action Item", "Idea", "Reading", "Personal"] as NoteCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-md py-xs font-label text-label-md border transition-colors ${
                  category === cat
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface-subtle text-on-surface-subtle border-outline"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-sm flex-wrap">
            <span className="font-mono text-mono-xs uppercase text-on-surface-muted w-full">
              Memory Tier
            </span>
            {(["ephemeral", "episodic", "evergreen"] as MemoryTier[]).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => {
                  setMemoryTier(tier);
                  setNeedsReview(false);
                }}
                className={`rounded-full px-md py-xs font-mono text-mono-xs uppercase border transition-colors ${
                  memoryTier === tier
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface-subtle text-on-surface-subtle border-outline"
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Auto-Filing Bar */}
      <footer className="sticky bottom-0 z-20 bg-surface-card border-t border-outline px-lg py-md flex items-center justify-between gap-md">
        <div className="flex items-center gap-sm flex-wrap">
          <span className="font-mono text-mono-xs uppercase text-on-surface">
            Category: {category} ({confidencePct}%)
          </span>
          <span className="text-on-surface-muted">·</span>
          <span className="font-mono text-mono-xs uppercase text-on-surface-muted tabular-nums">
            Urgency: {urgency}/5
          </span>
        </div>
        <button
          type="button"
          onClick={() => setIsEditingMeta((prev) => !prev)}
          className="font-label text-label-md text-on-surface underline underline-offset-4 hover:opacity-75"
        >
          {isEditingMeta ? "Done" : "Edit"}
        </button>
      </footer>

      <CameraCaptureModal
        open={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onFileSelected={handleNewFile}
      />
    </div>
  );
}
