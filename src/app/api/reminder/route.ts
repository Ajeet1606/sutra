import { NextRequest, NextResponse } from "next/server";
import {
  SARVAM_BASE_URL,
  getSarvamApiKey,
  missingKeyResponse,
  parseSarvamError,
  sarvamHeaders,
} from "@/lib/sarvam";
import { ReminderExtraction } from "@/types/note";

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function POST(request: NextRequest) {
  const apiKey = getSarvamApiKey();
  if (!apiKey) return missingKeyResponse();

  let body: { text?: string; nowLocalISO?: string; timezoneOffset?: string };
  try {
    body = (await request.json()) as {
      text?: string;
      nowLocalISO?: string;
      timezoneOffset?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const text = body.text?.trim();
  if (!text) {
    return NextResponse.json({ error: "text is required." }, { status: 400 });
  }

  const nowLocalISO = body.nowLocalISO?.trim() || new Date().toISOString();
  const timezoneOffset = body.timezoneOffset?.trim() || "+00:00";

  const systemPrompt = [
    "You extract a reminder / calendar event from a short personal note in English, Hindi, or Hinglish.",
    `Current user local datetime: ${nowLocalISO} (timezone offset ${timezoneOffset}).`,
    "Return ONLY valid JSON (no markdown fences, no commentary) matching this exact shape:",
    '{ "hasReminder": boolean, "title": string, "remindAtISO": string | null, "timeAssumed": boolean }',
    "",
    "Rules:",
    '- Set hasReminder=true ONLY if the note asks to be reminded or mentions a specific date, day of week, or clock time (e.g., "1st of Jan", "tomorrow 8pm", "kal subah 9 baje", "parso", "on Wednesday", "at 9 PM", "next Monday").',
    '- If a date is mentioned with NO year (like "1st of Jan" when current date is Dec 26, 2026), pick the NEXT upcoming occurrence (e.g., 2027-01-01).',
    '- Format remindAtISO as a full ISO-8601 string WITH the user\'s timezone offset (e.g., "2027-01-01T09:00:00+05:30").',
    "- If the note specifies a date/day without a clock time, default to 09:00:00 local time and set timeAssumed=true.",
    "- If the note specifies a rough time of day: morning/subah = 09:00, afternoon/dopahar = 14:00, evening/shaam = 18:00, night/raat = 21:00 (timeAssumed=true).",
    "- If the note specifies an exact time (e.g., 7:30 PM, 9 baje), set timeAssumed=false.",
    '- title should be a crisp 2-6 word action phrase (e.g., "Take medicine", "Pay electricity bill", "Call Mom").',
    '- If there is no concrete date/time/reminder intent, return { "hasReminder": false, "title": "", "remindAtISO": null, "timeAssumed": false }.',
  ].join("\n");

  try {
    const res = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
      method: "POST",
      headers: sarvamHeaders(apiKey, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        model: "sarvam-105b",
        reasoning_effort: "none",
        temperature: 0.1,
        max_tokens: 300,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text.slice(0, 1200) },
        ],
      }),
    });

    if (!res.ok) {
      const errMsg = await parseSarvamError(res);
      return NextResponse.json({ error: errMsg }, { status: res.status });
    }

    const data = (await res.json()) as ChatCompletionResponse;
    const content = data.choices?.[0]?.message?.content ?? "";
    const parsed = extractJsonObject(content);

    if (!parsed || parsed.hasReminder !== true || typeof parsed.remindAtISO !== "string") {
      const empty: ReminderExtraction = {
        hasReminder: false,
        title: "",
        remindAtISO: null,
        timeAssumed: false,
      };
      return NextResponse.json(empty);
    }

    const ms = new Date(parsed.remindAtISO).getTime();
    if (!Number.isFinite(ms)) {
      const empty: ReminderExtraction = {
        hasReminder: false,
        title: "",
        remindAtISO: null,
        timeAssumed: false,
      };
      return NextResponse.json(empty);
    }

    const result: ReminderExtraction = {
      hasReminder: true,
      title: typeof parsed.title === "string" ? parsed.title.trim().slice(0, 80) : "Reminder",
      remindAtISO: parsed.remindAtISO,
      timeAssumed: Boolean(parsed.timeAssumed),
    };

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to extract reminder.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
