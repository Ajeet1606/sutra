import { NextRequest, NextResponse } from "next/server";
import {
  SARVAM_BASE_URL,
  getSarvamApiKey,
  missingKeyResponse,
  parseSarvamError,
  sarvamHeaders,
} from "@/lib/sarvam";

const STYLE_RULES =
  'Remove filler words (um, uh, hmm, like, you know), resolve mid-sentence self-corrections, preserve English, Hindi, Hinglish, and technical terms exactly. If the speaker mentions multiple distinct tasks or points, format each on its own line as a Markdown bullet starting with "- ".';

interface SarvamDictateResponse {
  transcript?: string;
  text?: string;
  corrections?: Array<{ heard: string; wrote: string; source?: string }>;
  degraded?: string | null;
}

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

async function refineWithSarvam105B(params: {
  apiKey: string;
  transcript: string;
  customTerms: string[];
}): Promise<{ title?: string; cleanText: string; refined: boolean }> {
  const vocabLine =
    params.customTerms.length > 0
      ? `Preserve exact spellings for these custom terms if mentioned: ${params.customTerms.slice(0, 80).join(", ")}.`
      : "";

  const systemPrompt = [
    "You refine raw voice dictation into a crisp, meaningful note for a minimalist note-taking app.",
    "Return ONLY valid JSON (no markdown fences, no commentary) matching this exact shape:",
    '{ "title": string, "cleanText": string }',
    "",
    "Rules:",
    "- Remove ALL filler words, hedging, rambling intros, and spoken scaffolding (e.g., um, uh, hmm, like, you know, basically, actually, haan, ek kaam karna hai, I was just thinking, I need to make sure to).",
    "- Resolve mid-sentence self-corrections so only the final intended meaning remains.",
    "- Keep ONLY meaningful substance: key action items, ideas, facts, quotes, names, numbers, amounts, dates, and times (e.g., 'on 1st Jan', 'tomorrow at 5 PM', 'Wednesday').",
    "- Do NOT invent or add facts that weren't spoken.",
    "- Preserve the speaker's language and script (English stays English, Hindi stays Hindi, Hinglish stays natural Hinglish—do NOT translate).",
    "- If there is 1 short thought/task/question, output a single crisp sentence for cleanText.",
    '- If there are 2+ distinct tasks, reminders, or points, format each on its own line starting with "- ".',
    "- Keep title concise (2-6 words, no trailing period).",
    vocabLine,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
    method: "POST",
    headers: sarvamHeaders(params.apiKey, { "Content-Type": "application/json" }),
    body: JSON.stringify({
      model: "sarvam-105b",
      reasoning_effort: "none",
      temperature: 0.1,
      max_tokens: 500,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: params.transcript.slice(0, 4000) },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(await parseSarvamError(res));
  }

  const data = (await res.json()) as ChatCompletionResponse;
  const content = data.choices?.[0]?.message?.content ?? "";
  const parsed = extractJsonObject(content);
  if (!parsed) {
    throw new Error("Could not parse refined note JSON.");
  }

  const cleanText =
    typeof parsed.cleanText === "string" && parsed.cleanText.trim().length > 0
      ? parsed.cleanText.trim()
      : params.transcript;
  const title =
    typeof parsed.title === "string" && parsed.title.trim().length > 0
      ? parsed.title.trim().slice(0, 80)
      : undefined;

  return { title, cleanText, refined: true };
}

export async function POST(request: NextRequest) {
  const apiKey = getSarvamApiKey();
  if (!apiKey) return missingKeyResponse();

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form data." }, { status: 400 });
  }

  const audioFile = formData.get("file");
  if (!(audioFile instanceof Blob) || audioFile.size === 0) {
    return NextResponse.json({ error: "Audio file is required." }, { status: 400 });
  }

  const languageCode = (formData.get("languageCode") as string | null) || "auto";
  const rawVocab = formData.get("customVocabulary") as string | null;

  let customTerms: string[] = [];
  if (rawVocab) {
    try {
      const parsed = JSON.parse(rawVocab) as unknown;
      if (Array.isArray(parsed)) {
        customTerms = parsed
          .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
          .slice(0, 1000)
          .map((word) => word.trim());
      }
    } catch {
      return NextResponse.json(
        { error: "customVocabulary must be a JSON string array." },
        { status: 400 }
      );
    }
  }

  const outbound = new FormData();
  const filename = audioFile instanceof File && audioFile.name ? audioFile.name : "recording.webm";
  outbound.append("file", audioFile, filename);
  outbound.append("model", "dictate-v1");
  // /v2/dictate natively auto-detects language when language_code is "auto"
  outbound.append("language_code", languageCode);
  outbound.append("mode", languageCode === "auto" ? "codemix" : "transcribe");
  outbound.append(
    "style",
    JSON.stringify({
      preset: "clean",
      rules: STYLE_RULES,
    })
  );
  if (customTerms.length > 0) {
    outbound.append("vocabulary", JSON.stringify(customTerms.map((word) => ({ word }))));
  }

  try {
    // Step 1: Transcribe & preserve verbatim text with Sarvam Dictate (dictate-v1)
    const res = await fetch(`${SARVAM_BASE_URL}/v2/dictate`, {
      method: "POST",
      headers: sarvamHeaders(apiKey),
      body: outbound,
    });

    if (!res.ok) {
      const errMsg = await parseSarvamError(res);
      return NextResponse.json({ error: errMsg }, { status: res.status });
    }

    const data = (await res.json()) as SarvamDictateResponse;
    const rawTranscript = (data.transcript ?? data.text ?? "").trim();
    const dictateCleanText = (data.text ?? data.transcript ?? "").trim();

    if (!dictateCleanText) {
      return NextResponse.json({
        rawTranscript,
        cleanText: "",
        refined: false,
        corrections: data.corrections ?? [],
        degraded: data.degraded ?? null,
      });
    }

    // Step 2: Refine with Sarvam 105B to strip remaining fillers/rambling and extract meaningful note
    let finalCleanText = dictateCleanText;
    let finalTitle: string | undefined;
    let refined = false;
    try {
      const result = await refineWithSarvam105B({
        apiKey,
        transcript: dictateCleanText,
        customTerms,
      });
      finalCleanText = result.cleanText;
      finalTitle = result.title;
      refined = result.refined;
    } catch (refineErr) {
      console.warn("[/api/dictate] Sarvam 105B refinement skipped:", refineErr);
    }

    return NextResponse.json({
      rawTranscript,
      cleanText: finalCleanText,
      title: finalTitle,
      refined,
      corrections: data.corrections ?? [],
      degraded: data.degraded ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reach Sarvam Dictate API.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
