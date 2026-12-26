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

  let vocabWords: Array<{ word: string }> = [];
  if (rawVocab) {
    try {
      const parsed = JSON.parse(rawVocab) as unknown;
      if (Array.isArray(parsed)) {
        vocabWords = parsed
          .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
          .slice(0, 1000)
          .map((word) => ({ word: word.trim() }));
      }
    } catch {
      return NextResponse.json({ error: "customVocabulary must be a JSON string array." }, { status: 400 });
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
  if (vocabWords.length > 0) {
    outbound.append("vocabulary", JSON.stringify(vocabWords));
  }

  try {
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
    const cleanText = (data.text ?? data.transcript ?? "").trim();

    return NextResponse.json({
      rawTranscript,
      cleanText,
      corrections: data.corrections ?? [],
      degraded: data.degraded ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reach Sarvam Dictate API.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
