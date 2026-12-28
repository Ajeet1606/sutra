import Dexie, { type EntityTable } from "dexie";
import { setAllMarkdownItemsChecked } from "@/lib/format";
import { cancelPushReminder } from "@/lib/push";
import { NoteRecord } from "@/types/note";

class SutraDatabase extends Dexie {
  notes!: EntityTable<NoteRecord, "id">;

  constructor() {
    super("SutraDB");
    this.version(1).stores({
      notes: "id, createdAt, updatedAt, category, memoryTier, isDone, deleteAt, urgency, source",
    });
  }
}

export const db = new SutraDatabase();

export const DAY_MS = 24 * 60 * 60 * 1000;
export const EPISODIC_INBOX_WINDOW_MS = 48 * 60 * 60 * 1000;

/**
 * 3-Tier Memory Lifecycle Garbage Collector:
 * - Purges expired `ephemeral` notes whose 24-hour grace period (`deleteAt`) has passed.
 * - Returns overdue unchecked ephemeral tasks (>24h old) so the UI can prompt 1-tap Done / Push to Today.
 */
export async function runMemoryGarbageCollector(): Promise<{
  purgedCount: number;
  overdueNotes: NoteRecord[];
}> {
  const now = Date.now();
  const allNotes = await db.notes.toArray();

  const expiredIds = allNotes
    .filter(
      (n) =>
        n.memoryTier === "ephemeral" &&
        n.isDone &&
        typeof n.deleteAt === "number" &&
        n.deleteAt <= now
    )
    .map((n) => n.id);

  if (expiredIds.length > 0) {
    await db.notes.bulkDelete(expiredIds);
  }

  const overdueNotes = allNotes.filter(
    (n) =>
      n.memoryTier === "ephemeral" &&
      !n.isDone &&
      now - n.createdAt > DAY_MS
  );

  return {
    purgedCount: expiredIds.length,
    overdueNotes,
  };
}

export async function toggleNoteDone(note: NoteRecord, done: boolean): Promise<void> {
  const now = Date.now();
  const updates: Partial<NoteRecord> = {
    isDone: done,
    cleanText: setAllMarkdownItemsChecked(note.cleanText, done),
    updatedAt: now,
  };
  if (note.memoryTier === "ephemeral") {
    updates.deleteAt = done ? now + DAY_MS : undefined;
  }
  if (done && note.pushMessageId) {
    if (!note.pushScheduledAt || note.pushScheduledAt > now) {
      void cancelPushReminder(note.pushMessageId);
    }
    updates.pushMessageId = undefined;
    updates.pushScheduledAt = undefined;
  }
  await db.notes.update(note.id, updates);
}

export async function pushNoteToToday(noteId: string): Promise<void> {
  const now = Date.now();
  await db.notes.update(noteId, {
    createdAt: now,
    updatedAt: now,
    isDone: false,
    deleteAt: undefined,
  });
}

export function isNoteVisibleInActiveInbox(note: NoteRecord, now = Date.now()): boolean {
  // Checked-off ephemeral notes hide from active feed (24h grace period before permanent purge)
  if (note.memoryTier === "ephemeral" && note.isDone) {
    return false;
  }
  // Episodic notes drop out of active Inbox after 48 hours (remain searchable in History & /api/ask)
  if (note.memoryTier === "episodic" && now - note.createdAt > EPISODIC_INBOX_WINDOW_MS) {
    return false;
  }
  return true;
}

export function isNoteEligibleForAskContext(note: NoteRecord): boolean {
  // Ephemeral chores are NEVER sent to /api/ask long-term search context
  return note.memoryTier === "evergreen" || note.memoryTier === "episodic";
}

export function exportNotesAsMarkdown(notes: NoteRecord[]): string {
  const sorted = [...notes].sort((a, b) => b.createdAt - a.createdAt);
  const lines: string[] = [
    "# Sutra Notes Export",
    "",
    `Exported on ${new Date().toLocaleString()} · ${sorted.length} notes`,
    "",
    "---",
    "",
  ];

  for (const note of sorted) {
    lines.push(`## ${note.title}`);
    lines.push(
      `- **Category:** ${note.category} | **Tier:** ${note.memoryTier} | **Urgency:** ${note.urgency}/5 | **Source:** ${note.source} | **Created:** ${new Date(note.createdAt).toLocaleString()}`
    );
    lines.push("");
    lines.push(note.cleanText);
    if (note.rawTranscript) {
      lines.push("");
      lines.push(`> *Raw transcript:* ${note.rawTranscript}`);
    }
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  return lines.join("\n");
}

export async function clearAllLocalData(): Promise<void> {
  await db.notes.clear();
}
