import { NextRequest, NextResponse } from "next/server";
import {
  SARVAM_BASE_URL,
  getSarvamApiKey,
  missingKeyResponse,
  parseSarvamError,
  sarvamHeaders,
} from "@/lib/sarvam";
import { ClassificationResult, MemoryTier, NoteCategory } from "@/types/note";

interface PrismResponse {
  answers?: {
    category?: {
      choice?: string;
      confidence?: number;
      probabilities?: Record<string, number>;
    };
    memoryTier?: {
      choice?: string;
      confidence?: number;
      probabilities?: Record<string, number>;
    };
    isActionable?: {
      noul?: number;
    };
    urgency?: {
      score?: number;
    };
    hasReminder?: {
      noul?: number;
    };
  };
}

const CATEGORY_MAP: Record<string, NoteCategory> = {
  action_item: "Action Item",
  idea: "Idea",
  reading: "Reading",
  personal: "Personal",
};

const TIER_MAP: Record<string, MemoryTier> = {
  ephemeral: "ephemeral",
  episodic: "episodic",
  evergreen: "evergreen",
};

export async function POST(request: NextRequest) {
  const apiKey = getSarvamApiKey();
  if (!apiKey) return missingKeyResponse();

  let body: { text?: string; source?: string };
  try {
    body = (await request.json()) as { text?: string; source?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const text = body.text?.trim();
  if (!text) {
    return NextResponse.json({ error: "Note text is required for classification." }, { status: 400 });
  }

  const state = body.source ? `[Source: ${body.source}]\n${text}` : text;

  try {
    const res = await fetch(`${SARVAM_BASE_URL}/v2/systemone`, {
      method: "POST",
      headers: sarvamHeaders(apiKey, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        model: "sarvam-prism",
        state,
        questions: {
          category: {
            type: "choice",
            instructions: "Classify this note into the single best category.",
            criteria: {
              action_item: "Tasks, errands, reminders, bills, checklists, or things to do",
              idea: "Product ideas, creative thoughts, architecture sketches, or brainstorming",
              reading: "Book quotes, article excerpts, study highlights, or reference material",
              personal: "Journal entries, trips, life events, personal logs, or miscellaneous notes",
            },
          },
          memoryTier: {
            type: "choice",
            instructions: "Decide how long this note should live in memory.",
            criteria: {
              ephemeral: "One-off chores, reminders, or short-lived errands (e.g., buy milk, pay bill, take medicine)",
              episodic: "Time-anchored events, meetings, trips, or journal moments (e.g., Goa trip, Tuesday standup)",
              evergreen: "Timeless ideas, book quotes, technical concepts, or durable reference knowledge",
            },
          },
          isActionable: {
            type: "noul",
            instructions: "Does this note require the user to take a concrete action or complete a task?",
          },
          urgency: {
            type: "score",
            instructions: "Rate how urgent this note is to act on soon.",
            criteria: ["none", "low", "moderate", "high", "critical"],
          },
          hasReminder: {
            type: "noul",
            instructions:
              "Does this note ask to be reminded or mention a specific future date, day, or clock time (e.g. tomorrow, 1st Jan, Wednesday, 9 PM, kal subah)?",
          },
        },
      }),
    });

    if (!res.ok) {
      const errMsg = await parseSarvamError(res);
      return NextResponse.json({ error: errMsg }, { status: res.status });
    }

    const data = (await res.json()) as PrismResponse;
    const answers = data.answers ?? {};

    const catAnswer = answers.category;
    const rawCatKey = catAnswer?.choice ?? "personal";
    const category = CATEGORY_MAP[rawCatKey] ?? "Personal";
    const categoryConfidence =
      typeof catAnswer?.confidence === "number"
        ? catAnswer.confidence
        : catAnswer?.probabilities?.[rawCatKey] ?? 0.5;

    const tierAnswer = answers.memoryTier;
    const rawTierKey = tierAnswer?.choice ?? "episodic";
    const tierConfidence =
      typeof tierAnswer?.confidence === "number"
        ? tierAnswer.confidence
        : tierAnswer?.probabilities?.[rawTierKey] ?? 0.5;

    // Confidence Rule: < 0.85 defaults safely to `episodic` and flags `needsReview: true`
    const needsReview = tierConfidence < 0.85;
    const memoryTier: MemoryTier = needsReview
      ? "episodic"
      : TIER_MAP[rawTierKey] ?? "episodic";

    const actionableConfidence =
      typeof answers.isActionable?.noul === "number" ? answers.isActionable.noul : 0;
    const isActionable = actionableConfidence >= 0.5;

    // Prism score is 0-indexed weighted sum across 5 levels (0..4) -> map to 1..5
    const rawScore = typeof answers.urgency?.score === "number" ? answers.urgency.score : 1;
    const urgency = Math.min(5, Math.max(1, Math.round(rawScore) + 1));

    const reminderConfidence =
      typeof answers.hasReminder?.noul === "number" ? answers.hasReminder.noul : 0;
    const hasReminder = reminderConfidence >= 0.55;

    const result: ClassificationResult = {
      category,
      categoryConfidence,
      memoryTier,
      tierConfidence,
      isActionable,
      actionableConfidence,
      urgency,
      needsReview,
      hasReminder,
      reminderConfidence,
    };

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reach Sarvam Prism API.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
