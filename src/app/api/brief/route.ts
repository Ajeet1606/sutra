import { NextRequest, NextResponse } from "next/server";
import { getBriefPeriod } from "@/lib/format";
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
  const rawLang = body.languageCode || "en-IN";
  const mode: "en-IN" | "hi-IN" | "hinglish" =
    rawLang === "hi-IN" ? "hi-IN" : rawLang === "auto" || rawLang === "hinglish" ? "hinglish" : "en-IN";
  const ttsLanguageCode = mode === "en-IN" ? "en-IN" : "hi-IN";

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

  let script: string;
  if (mode === "hi-IN") {
    if (cleanedTasks.length === 0) {
      script = `${hindiGreeting}। आपका सूत्र इनबॉक्स शांत और साफ़ है—${hindiTimeframe} के लिए कोई ज़रूरी काम नहीं है।`;
    } else {
      const ordinals = ["पहला", "दूसरा", "तीसरा"];
      const numbered = cleanedTasks.map((item, idx) => `${ordinals[idx] ?? "अगला"}: ${item}।`);
      script = `${hindiGreeting}। ${hindiTimeframe} के लिए आपके ${cleanedTasks.length} ज़रूरी काम हैं। ${numbered.join(
        " "
      )} एक-एक करके आराम से पूरा करें।`;
    }
  } else if (mode === "hinglish") {
    if (cleanedTasks.length === 0) {
      script = `${greeting}! Aapka Sutra inbox bilkul clear hai—${hinglishTimeframe} ke liye koi urgent task pending nahi hai.`;
    } else {
      const ordinals = ["Pehla", "Doosra", "Teesra"];
      const numbered = cleanedTasks.map((item, idx) => `${ordinals[idx] ?? "Agla"}: ${item}.`);
      script = `${greeting}! ${hinglishTimeframe} ke liye aapke ${cleanedTasks.length} urgent ${
        cleanedTasks.length === 1 ? "task hai" : "tasks hain"
      }. ${numbered.join(" ")} Ek-ek karke calmly complete kar lo.`;
    }
  } else {
    if (cleanedTasks.length === 0) {
      script = `${greeting}. Your Sutra inbox is calm and clear—you have no urgent tasks waiting ${timeframe}.`;
    } else {
      const numbered = cleanedTasks.map(
        (item, idx) => `${idx === 0 ? "First" : idx === 1 ? "Second" : "Third"}: ${item}.`
      );
      script = `${greeting}. Here is your Sutra brief with ${cleanedTasks.length} urgent ${
        cleanedTasks.length === 1 ? "task" : "tasks"
      } for ${timeframe}. ${numbered.join(" ")} Take them one calm step at a time.`;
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
