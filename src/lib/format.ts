import { VALID_BULBUL_CODES } from "@/lib/languages";
import { NoteRecord } from "@/types/note";

export function deriveTitleFromText(text: string, fallback = "Captured Note"): string {
  const firstLine = text
    .split("\n")
    .map((line) => line.replace(/^#{1,6}\s+/, "").replace(/^[-*•]\s*(\[[ xX]\])?\s*/, "").trim())
    .find((line) => line.length > 0);
  if (!firstLine) return fallback;
  if (firstLine.length <= 54) return firstLine;
  return `${firstLine.slice(0, 51).trimEnd()}…`;
}

export function formatRelativeTimestamp(timestamp: number): string {
  const now = Date.now();
  const diffMs = now - timestamp;
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return "JUST NOW";
  if (diffMin < 60) return `${diffMin}M AGO`;

  const date = new Date(timestamp);
  const today = new Date(now);
  const isSameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();

  if (isSameDay) {
    return date
      .toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
      .toUpperCase();
  }

  const yesterday = new Date(now - 24 * 60 * 60 * 1000);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) return "YESTERDAY";

  return date
    .toLocaleDateString([], { month: "short", day: "numeric" })
    .toUpperCase();
}

export function formatFullTimestamp(timestamp: number): string {
  const d = new Date(timestamp);
  const day = d.toLocaleDateString([], { month: "short", day: "numeric" }).toUpperCase();
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).toUpperCase();
  return `${day} · ${time}`;
}

export function formatDuration(seconds = 0): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export function formatTimerPadded(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins.toString().padStart(2, "0")}:${rem.toString().padStart(2, "0")}`;
}

export function getCategoryTagClasses(category: NoteRecord["category"]): string {
  switch (category) {
    case "Action Item":
      return "bg-tag-action text-on-tag-action";
    case "Idea":
      return "bg-tag-idea text-on-tag-idea";
    case "Reading":
      return "bg-tag-reading text-on-tag-reading";
    default:
      return "bg-tag-personal text-on-tag-personal";
  }
}

export function parseBulletLines(text: string): Array<{
  kind: "heading" | "checklist" | "bullet" | "text";
  content: string;
  checked?: boolean;
  lineIndex: number;
}> {
  const lines = text.split("\n");
  return lines
    .map((raw, lineIndex) => ({ line: raw.trim(), lineIndex }))
    .filter((entry) => entry.line.length > 0)
    .map(({ line, lineIndex }) => {
      if (line.startsWith("#")) {
        return { kind: "heading" as const, content: line.replace(/^#{1,6}\s*/, ""), lineIndex };
      }
      const checkMatch = line.match(/^[-*•]\s*\[([ xX])\]\s*(.*)$/);
      if (checkMatch) {
        return {
          kind: "checklist" as const,
          checked: checkMatch[1].toLowerCase() === "x",
          content: checkMatch[2],
          lineIndex,
        };
      }
      if (/^[-*•]\s+/.test(line)) {
        return { kind: "bullet" as const, content: line.replace(/^[-*•]\s+/, ""), lineIndex };
      }
      return { kind: "text" as const, content: line, lineIndex };
    });
}

/**
 * Toggles either an existing markdown checklist line (`- [ ]`/`- [x]`)
 * or converts a plain bullet line (`- `, `* `, `• `) into a checked/unchecked item.
 */
export function toggleMarkdownItemLine(
  text: string,
  lineIndex: number,
  nextChecked: boolean
): string {
  const lines = text.split("\n");
  const target = lines[lineIndex];
  if (target === undefined) return text;
  const mark = nextChecked ? "x" : " ";

  if (/^\s*[-*•]\s*\[[ xX]\]/.test(target)) {
    lines[lineIndex] = target.replace(/^(\s*[-*•]\s*)\[[ xX]\]/, `$1[${mark}]`);
  } else if (/^\s*[-*•]\s+/.test(target)) {
    lines[lineIndex] = target.replace(/^(\s*[-*•]\s+)/, `- [${mark}] `);
  }
  return lines.join("\n");
}

/**
 * Marks all checklist/bullet items in a note as checked or unchecked together.
 */
export function setAllMarkdownItemsChecked(text: string, checked: boolean): string {
  const mark = checked ? "x" : " ";
  return text
    .split("\n")
    .map((line) => {
      if (/^\s*[-*•]\s*\[[ xX]\]/.test(line)) {
        return line.replace(/^(\s*[-*•]\s*)\[[ xX]\]/, `$1[${mark}]`);
      }
      if (/^\s*[-*•]\s+/.test(line)) {
        return line.replace(/^(\s*[-*•]\s+)/, `- [${mark}] `);
      }
      return line;
    })
    .join("\n");
}

/**
 * Extracts individual unchecked task items from a note's markdown body so the
 * audio brief reads the real tasks instead of just a generic heading like "Today's Plan".
 */
export function extractUncheckedTaskItems(cleanText: string, fallbackTitle?: string): string[] {
  const blocks = parseBulletLines(cleanText);
  const items: string[] = [];

  for (const b of blocks) {
    if (b.kind === "heading") continue;
    if (b.kind === "checklist" && b.checked) continue;
    const cleaned = b.content.replace(/\s+/g, " ").trim().slice(0, 120);
    if (cleaned) items.push(cleaned);
  }

  if (items.length > 0) return items;

  // Fallback only if there were no list items at all (and don't repeat all-checked lists)
  const hadChecklists = blocks.some((b) => b.kind === "checklist");
  if (hadChecklists) return [];

  const fb = (fallbackTitle || "").replace(/^[-*•#\[\]xX\s]+/, "").trim().slice(0, 120);
  return fb ? [fb] : [];
}

export type CaptureLanguage = string;

export function normalizeCaptureLanguage(lang?: string): CaptureLanguage {
  if (lang && VALID_BULBUL_CODES.has(lang)) return lang;
  return "auto";
}

export function getBriefPeriod(hour: number): {
  label: string;
  greeting: string;
  timeframe: string;
  hindiGreeting: string;
  hindiTimeframe: string;
  hinglishTimeframe: string;
} {
  if (hour >= 5 && hour < 12) {
    return {
      label: "MORNING BRIEF",
      greeting: "Good morning",
      timeframe: "today",
      hindiGreeting: "सुप्रभात",
      hindiTimeframe: "आज",
      hinglishTimeframe: "aaj",
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      label: "AFTERNOON BRIEF",
      greeting: "Good afternoon",
      timeframe: "this afternoon",
      hindiGreeting: "नमस्कार",
      hindiTimeframe: "आज दोपहर",
      hinglishTimeframe: "aaj dopahar",
    };
  }
  if (hour >= 17 && hour < 21) {
    return {
      label: "EVENING BRIEF",
      greeting: "Good evening",
      timeframe: "this evening",
      hindiGreeting: "शुभ संध्या",
      hindiTimeframe: "आज शाम",
      hinglishTimeframe: "aaj shaam",
    };
  }
  return {
    label: "TONIGHT'S BRIEF",
    greeting: "Good evening",
    timeframe: "tonight",
    hindiGreeting: "शुभ संध्या",
    hindiTimeframe: "आज रात",
    hinglishTimeframe: "aaj raat",
  };
}
