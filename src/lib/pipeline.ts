import { db } from "@/lib/db";
import { deriveTitleFromText } from "@/lib/format";
import { loadSettings } from "@/lib/settings";
import {
  ClassificationResult,
  DictateResult,
  DistillResult,
  NoteRecord,
  ReminderExtraction,
  ScanResult,
} from "@/types/note";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function readJsonError(res: Response): Promise<ApiError> {
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  return new ApiError(
    data.error || `Request failed with HTTP ${res.status}`,
    res.status,
    data.code
  );
}

export async function classifyText(
  text: string,
  source: NoteRecord["source"]
): Promise<ClassificationResult> {
  const res = await fetch("/api/classify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, source }),
  });
  if (!res.ok) throw await readJsonError(res);
  return (await res.json()) as ClassificationResult;
}

export const MAX_DICTATE_DURATION_SEC = 30;
export const MAX_DICTATE_FILE_BYTES = 10_000_000; // ~10 MB Sarvam Dictate limit

export async function dictateAudio(
  audioBlob: Blob,
  filename: string,
  languageCodeOverride?: string,
  durationSec?: number
): Promise<DictateResult> {
  if (typeof durationSec === "number" && durationSec > MAX_DICTATE_DURATION_SEC) {
    throw new Error(
      `Recording is ${Math.round(durationSec)}s. Sarvam Dictate accepts up to ${MAX_DICTATE_DURATION_SEC}s per note.`
    );
  }
  if (audioBlob.size > MAX_DICTATE_FILE_BYTES) {
    throw new Error("Audio file exceeds the 10 MB limit for Sarvam Dictate.");
  }

  const settings = loadSettings();
  const form = new FormData();
  form.append("file", audioBlob, filename);
  form.append("languageCode", languageCodeOverride || settings.defaultLanguage || "auto");
  form.append("customVocabulary", JSON.stringify(settings.customVocabulary));

  const res = await fetch("/api/dictate", {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw await readJsonError(res);
  return (await res.json()) as DictateResult;
}

export async function scanDocumentImage(file: File | Blob): Promise<ScanResult> {
  const settings = loadSettings();
  const form = new FormData();
  const name = file instanceof File && file.name ? file.name : "scan.jpg";
  form.append("file", file, name);
  form.append("language", settings.defaultLanguage || "en-IN");

  const res = await fetch("/api/scan", {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw await readJsonError(res);
  return (await res.json()) as ScanResult;
}

export async function distillScanMarkdown(rawMarkdown: string): Promise<DistillResult> {
  const res = await fetch("/api/distill", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rawMarkdown }),
  });
  if (!res.ok) throw await readJsonError(res);
  return (await res.json()) as DistillResult;
}

function getLocalIsoWithOffset(): { nowLocalISO: string; timezoneOffset: string } {
  const now = new Date();
  const offsetMin = -now.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  const tz = `${sign}${hh}:${mm}`;
  const pad = (n: number) => String(n).padStart(2, "0");
  const local =
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` +
    `T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}${tz}`;
  return { nowLocalISO: local, timezoneOffset: tz };
}

export async function extractReminder(text: string): Promise<ReminderExtraction | null> {
  try {
    const { nowLocalISO, timezoneOffset } = getLocalIsoWithOffset();
    const res = await fetch("/api/reminder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, nowLocalISO, timezoneOffset }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as ReminderExtraction;
    if (!data.hasReminder || !data.remindAtISO) return null;
    return data;
  } catch {
    return null;
  }
}

export async function processAndSaveVoiceNote(
  audioBlob: Blob,
  durationSec: number,
  mimeType: string,
  languageCodeOverride?: string
): Promise<NoteRecord> {
  const ext = mimeType.includes("mp4")
    ? "m4a"
    : mimeType.includes("wav")
    ? "wav"
    : mimeType.includes("ogg")
    ? "ogg"
    : "webm";

  const dictated = await dictateAudio(
    audioBlob,
    `sutra-voice.${ext}`,
    languageCodeOverride,
    durationSec
  );
  const cleanText = dictated.cleanText || dictated.rawTranscript;
  if (!cleanText) {
    throw new Error("No speech was detected in the recording.");
  }

  const classification = await classifyText(cleanText, "voice");
  const reminder = classification.hasReminder
    ? await extractReminder(dictated.rawTranscript || cleanText)
    : null;
  const reminderMs = reminder?.remindAtISO ? new Date(reminder.remindAtISO).getTime() : undefined;
  const hasValidReminder = typeof reminderMs === "number" && Number.isFinite(reminderMs);

  const now = Date.now();
  const note: NoteRecord = {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    source: "voice",
    title: dictated.title || deriveTitleFromText(cleanText, "Voice Note"),
    cleanText,
    rawTranscript: dictated.rawTranscript,
    category: classification.category,
    categoryConfidence: classification.categoryConfidence,
    memoryTier: classification.memoryTier,
    tierConfidence: classification.tierConfidence,
    isActionable: classification.isActionable,
    actionableConfidence: classification.actionableConfidence,
    urgency: classification.urgency,
    needsReview: classification.needsReview,
    isDone: false,
    audioBlob,
    audioDurationSec: Math.max(1, Math.round(durationSec)),
    audioMimeType: mimeType || audioBlob.type || "audio/webm",
    reminderAt: hasValidReminder ? reminderMs : undefined,
    reminderTitle: hasValidReminder ? reminder?.title : undefined,
    reminderTimeAssumed: hasValidReminder ? reminder?.timeAssumed : undefined,
    reminderConfidence: classification.reminderConfidence,
    dictateCorrections: dictated.corrections,
    dictateRefined: dictated.refined,
  };

  await db.notes.put(note);
  return note;
}

export async function runDemoHinglishVoicePipeline(): Promise<NoteRecord> {
  const res = await fetch("/demo/hinglish-sample.wav");
  if (!res.ok) {
    throw new Error("Bundled demo audio file could not be loaded.");
  }
  const blob = await res.blob();
  return processAndSaveVoiceNote(blob, 8, blob.type || "audio/wav");
}

export async function processAndSaveTextNote(text: string): Promise<NoteRecord> {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Note text cannot be empty.");

  const classification = await classifyText(trimmed, "text");
  const reminder = classification.hasReminder ? await extractReminder(trimmed) : null;
  const reminderMs = reminder?.remindAtISO ? new Date(reminder.remindAtISO).getTime() : undefined;
  const hasValidReminder = typeof reminderMs === "number" && Number.isFinite(reminderMs);

  const now = Date.now();
  const note: NoteRecord = {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    source: "text",
    title: deriveTitleFromText(trimmed, "Quick Note"),
    cleanText: trimmed,
    category: classification.category,
    categoryConfidence: classification.categoryConfidence,
    memoryTier: classification.memoryTier,
    tierConfidence: classification.tierConfidence,
    isActionable: classification.isActionable,
    actionableConfidence: classification.actionableConfidence,
    urgency: classification.urgency,
    needsReview: classification.needsReview,
    isDone: false,
    reminderAt: hasValidReminder ? reminderMs : undefined,
    reminderTitle: hasValidReminder ? reminder?.title : undefined,
    reminderTimeAssumed: hasValidReminder ? reminder?.timeAssumed : undefined,
    reminderConfidence: classification.reminderConfidence,
  };

  await db.notes.put(note);
  return note;
}
