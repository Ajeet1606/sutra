import { NextRequest, NextResponse } from "next/server";
import { getBriefPeriod } from "@/lib/format";
import { getLanguageMeta, normalizeBriefLanguage } from "@/lib/languages";
import {
  SARVAM_BASE_URL,
  getSarvamApiKey,
  missingKeyResponse,
  parseSarvamError,
  sarvamHeaders,
} from "@/lib/sarvam";

interface BriefTask {
  title: string;
  cleanText: string;
  urgency?: number;
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

function buildFallbackScript(params: {
  mode: string;
  cleanedTasks: string[];
  greeting: string;
  timeframe: string;
  hindiGreeting: string;
  hindiTimeframe: string;
  hinglishTimeframe: string;
}): string {
  const { mode, cleanedTasks, greeting, timeframe, hindiGreeting, hindiTimeframe, hinglishTimeframe } =
    params;

  if (mode === "hi-IN") {
    if (cleanedTasks.length === 0) {
      return `${hindiGreeting}। आपका सूत्र इनबॉक्स शांत और साफ़ है—${hindiTimeframe} के लिए कोई ज़रूरी काम नहीं है।`;
    }
    const ordinals = ["पहला", "दूसरा", "तीसरा"];
    const numbered = cleanedTasks.map((item, idx) => `${ordinals[idx] ?? "अगला"}: ${item}।`);
    return `${hindiGreeting}। ${hindiTimeframe} के लिए आपके ${cleanedTasks.length} ज़रूरी काम हैं। ${numbered.join(
      " "
    )} एक-एक करके आराम से पूरा करें।`;
  }

  if (mode === "auto") {
    if (cleanedTasks.length === 0) {
      return `${greeting}! Aapka Sutra inbox bilkul clear hai—${hinglishTimeframe} ke liye koi urgent task pending nahi hai.`;
    }
    const ordinals = ["Pehla", "Doosra", "Teesra"];
    const numbered = cleanedTasks.map((item, idx) => `${ordinals[idx] ?? "Agla"}: ${item}.`);
    return `${greeting}! ${hinglishTimeframe} ke liye aapke ${cleanedTasks.length} urgent ${
      cleanedTasks.length === 1 ? "task hai" : "tasks hain"
    }. ${numbered.join(" ")} Ek-ek karke calmly complete kar lo.`;
  }

  if (cleanedTasks.length === 0) {
    return `${greeting}. Your Sutra inbox is calm and clear—you have no urgent tasks waiting ${timeframe}.`;
  }
  const numbered = cleanedTasks.map(
    (item, idx) => `${idx === 0 ? "First" : idx === 1 ? "Second" : "Third"}: ${item}.`
  );
  return `${greeting}. Here is your Sutra brief with ${cleanedTasks.length} urgent ${
    cleanedTasks.length === 1 ? "task" : "tasks"
  } for ${timeframe}. ${numbered.join(" ")} Take them one calm step at a time.`;
}

async function phraseBriefWithSarvam105B(params: {
  apiKey: string;
  targetLanguageCode: string;
  greeting: string;
  timeframe: string;
  cleanedTasks: string[];
}): Promise<string> {
  const isHinglish = params.targetLanguageCode === "auto";
  const langMeta = getLanguageMeta(params.targetLanguageCode);
  const languageDirective = isHinglish
    ? "natural, warm Hinglish (Roman script, code-mixed Hindi and English)"
    : `${langMeta?.name ?? "Hindi"} written naturally in its native script (${
        langMeta?.nativeLabel ?? params.targetLanguageCode
      })`;

  const taskBlock =
    params.cleanedTasks.length === 0
      ? "There are NO urgent tasks waiting."
      : params.cleanedTasks.map((t, i) => `${i + 1}. ${t}`).join("\n");

  const systemPrompt = [
    `You write a crisp 15-30 second spoken audio brief for Sutra, a calm personal notes app.`,
    `Write the script strictly in ${languageDirective}.`,
    `Time of day greeting to match naturally: "${params.greeting}" for "${params.timeframe}".`,
    "Rules:",
    "- Output ONLY the plain spoken script text (no quotes, no bullet points, no markdown, no labels).",
    "- Keep it warm, calm, concise, and natural when read aloud by TTS.",
    "- Preserve brand/product/medicine names and numbers naturally.",
    "- Do NOT invent tasks or details that are not listed.",
  ].join("\n");

  const res = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
    method: "POST",
    headers: sarvamHeaders(params.apiKey, { "Content-Type": "application/json" }),
    body: JSON.stringify({
      model: "sarvam-105b",
      reasoning_effort: "none",
      temperature: 0.25,
      max_tokens: 400,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: taskBlock },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(await parseSarvamError(res));
  }

  const data = (await res.json()) as ChatCompletionResponse;
  const text = (data.choices?.[0]?.message?.content ?? "").trim();
  if (!text) throw new Error("Empty brief script returned from sarvam-105b.");
  return text;
}

export async function POST(request: NextRequest) {
  const apiKey = getSarvamApiKey();
  if (!apiKey) return missingKeyResponse();

  let body: { tasks?: BriefTask[]; languageCode?: string; localHour?: number };
  try {
    body = (await request.json()) as {
      tasks?: BriefTask[];
      languageCode?: string;
      localHour?: number;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const tasks = (Array.isArray(body.tasks) ? body.tasks : []).slice(0, 3);
  const mode = normalizeBriefLanguage(body.languageCode);
  const ttsLanguageCode = mode === "auto" ? "hi-IN" : mode;

  const localHour =
    typeof body.localHour === "number" && body.localHour >= 0 && body.localHour <= 23
      ? body.localHour
      : new Date().getHours();
  const { greeting, timeframe, hindiGreeting, hindiTimeframe, hinglishTimeframe } =
    getBriefPeriod(localHour);

  const cleanedTasks = tasks.map((t) =>
    (t.title || t.cleanText)
      .replace(/^[-*•#\[\]xX\s]+/, "")
      .replace(/\n+/g, ". ")
      .trim()
      .slice(0, 120)
  );

  let script = buildFallbackScript({
    mode,
    cleanedTasks,
    greeting,
    timeframe,
    hindiGreeting,
    hindiTimeframe,
    hinglishTimeframe,
  });

  // For any Indic language or Hinglish, phrase naturally via sarvam-105b so mixed-script task titles flow smoothly
  if (mode !== "en-IN") {
    try {
      script = await phraseBriefWithSarvam105B({
        apiKey,
        targetLanguageCode: mode,
        greeting,
        timeframe,
        cleanedTasks,
      });
    } catch (err) {
      console.warn("[/api/brief] sarvam-105b phrasing skipped, using fallback script:", err);
    }
  }

  try {
    const res = await fetch(`${SARVAM_BASE_URL}/text-to-speech`, {
      method: "POST",
      headers: sarvamHeaders(apiKey, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        text: script.slice(0, 2400),
        language_code: ttsLanguageCode,
        model: "bulbul:v3",
        speaker: "shubh",
        speech_sample_rate: 22050,
      }),
    });

    if (!res.ok) {
      const errMsg = await parseSarvamError(res);
      return NextResponse.json({ error: errMsg }, { status: res.status });
    }

    const data = (await res.json()) as { audios?: string[] };
    const audioBase64 = data.audios?.[0];
    if (!audioBase64) {
      return NextResponse.json(
        { error: "Sarvam Bulbul returned no audio data." },
        { status: 502 }
      );
    }

    const wordCount = script.split(/\s+/).length;
    const durationEstimateSec = Math.max(8, Math.round(wordCount / 2.4));

    return NextResponse.json({
      audioBase64,
      mimeType: "audio/wav",
      script,
      durationEstimateSec,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reach Sarvam Bulbul TTS API.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
