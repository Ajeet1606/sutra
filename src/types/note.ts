export type NoteCategory = "Action Item" | "Idea" | "Reading" | "Personal";

export type MemoryTier = "ephemeral" | "episodic" | "evergreen";

export type NoteSource = "voice" | "scan" | "text";

export interface NoteRecord {
  id: string;
  createdAt: number;
  updatedAt: number;
  source: NoteSource;
  title: string;
  cleanText: string;
  rawTranscript?: string;
  category: NoteCategory;
  categoryConfidence?: number;
  memoryTier: MemoryTier;
  tierConfidence?: number;
  isActionable: boolean;
  actionableConfidence?: number;
  urgency: number; // 1..5
  needsReview: boolean;
  isDone: boolean;
  deleteAt?: number; // set to Date.now() + 24h when ephemeral note is checked off
  audioBlob?: Blob;
  audioDurationSec?: number;
  audioMimeType?: string;
  imageBlob?: Blob;
  imageUrl?: string; // used for seeded Stitch sample images under /images/
  isDoc?: boolean; // true for scanned pages/handwritten notes shown under Docs chip
  scanKind?: "label" | "document" | "reading" | "checklist";
  itemLabel?: string; // crisp 1-line name for scanned products/medicines/labels
  reminderAt?: number; // epoch ms when user wants a reminder
  reminderTitle?: string; // concise calendar event title
  reminderTimeAssumed?: boolean; // true if only a date was spoken (defaulted to 9:00 AM)
  reminderConfidence?: number; // Prism hasReminder probability
  pushMessageId?: string; // Upstash QStash messageId for cancel/reschedule
  pushScheduledAt?: number; // epoch ms of active Web Push alert
  dictateCorrections?: Array<{ heard: string; wrote: string; source?: string }>;
  dictateRefined?: boolean; // true when Sarvam 105B refined the raw dictation
}

export interface ReminderExtraction {
  hasReminder: boolean;
  title: string;
  remindAtISO: string | null;
  timeAssumed: boolean;
}

export type ScanKind = "label" | "document" | "reading" | "checklist";
export type LabelIntent = "buy" | "take" | "log";

export interface DistillResult {
  kind: ScanKind;
  itemLabel: string;
  cleanMarkdown: string;
  detailsSummary: string;
  suggestedIntent: LabelIntent;
}

export interface ClassificationResult {
  category: NoteCategory;
  categoryConfidence: number;
  memoryTier: MemoryTier;
  tierConfidence: number;
  isActionable: boolean;
  actionableConfidence: number;
  urgency: number;
  needsReview: boolean;
  hasReminder?: boolean;
  reminderConfidence?: number;
}

export interface DictateResult {
  rawTranscript: string;
  cleanText: string;
  title?: string;
  refined?: boolean;
  corrections?: Array<{ heard: string; wrote: string; source?: string }>;
  degraded?: string | null;
}

export interface ScanResult {
  extractedMarkdown: string;
  pageCount: number;
}

export interface AppSettings {
  customVocabulary: string[];
  autoFileHighConfidence: boolean;
  keepScreenAwake: boolean;
  defaultLanguage: string; // "auto" | "en-IN" | "hi-IN" (voice input / scan)
  briefLanguage: string; // "en-IN" | "hi-IN" | "auto" (spoken brief output only)
}

export const DEFAULT_SETTINGS: AppSettings = {
  customVocabulary: ["WebRTC", "Next.js", "Sarvam", "Playwright", "Vercel"],
  autoFileHighConfidence: true,
  keepScreenAwake: true,
  defaultLanguage: "auto",
  briefLanguage: "en-IN",
};
