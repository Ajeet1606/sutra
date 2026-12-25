import { NextRequest, NextResponse } from "next/server";
import {
  SARVAM_BASE_URL,
  getSarvamApiKey,
  missingKeyResponse,
  parseSarvamError,
  sarvamHeaders,
} from "@/lib/sarvam";
import { DistillResult, LabelIntent, ScanKind } from "@/types/note";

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

  let body: { rawMarkdown?: string };
  try {
    body = (await request.json()) as { rawMarkdown?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawMarkdown = body.rawMarkdown?.trim();
  if (!rawMarkdown) {
    return NextResponse.json({ error: "rawMarkdown is required." }, { status: 400 });
  }

  const systemPrompt = [
    "You distill raw OCR text or image descriptions captured by a camera in a minimalist note-taking app.",
    "Return ONLY valid JSON (no markdown fences, no commentary) matching this exact shape:",
    '{ "kind": "label" | "reading" | "checklist" | "document", "itemLabel": string, "cleanMarkdown": string, "detailsSummary": string, "suggestedIntent": "buy" | "take" | "log" }',
    "",
    "Rules:",
    '- Use kind="label" for medicine boxes/strips/bottles/tablets, product packaging, food labels, receipts, bills, or business cards—EVEN IF the OCR text is written as a scene description like "The image shows a hand holding a box of medication...".',
    '- Use kind="reading" for book pages, quotes, or printed article excerpts.',
    '- Use kind="checklist" for handwritten or printed task lists / checklists.',
    '- Use kind="document" for general handwritten notes, whiteboards, or longer structured pages.',
    '- For kind="label": itemLabel MUST be ultra-crisp (2-5 words max, e.g. "Uprise-D3 60 K", "Dolo 650mg", "Electricity Bill ₹1,420"). Prefer the brand name + strength. cleanMarkdown MUST just be that 1-line itemLabel. detailsSummary should keep ONLY useful product facts (e.g. generic name, active ingredient, strength, dosage, quantity, expiry) in 1-3 short lines. COMPLETELY IGNORE background/scene words like hand, wall, table, ceiling fan, air conditioner, electrical outlet, colors, or logos.',
    '- For kind="reading": keep the key quote or passage cleanly in cleanMarkdown; leave detailsSummary concise or empty.',
    '- For kind="checklist": format items cleanly as Markdown checklists ("- [ ] ...").',
    '- For kind="document": keep clean Markdown structure faithfully without over-summarizing.',
    '- suggestedIntent defaults to "take" for medicines, "buy" for consumables/groceries, or "log" for reference/history.',
  ].join("\n");

  try {
    const res = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
      method: "POST",
      headers: sarvamHeaders(apiKey, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        model: "sarvam-105b",
        reasoning_effort: "none",
        temperature: 0.1,
        max_tokens: 800,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: rawMarkdown.slice(0, 4000) },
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

    const allowedKinds: ScanKind[] = ["label", "reading", "checklist", "document"];
    const allowedIntents: LabelIntent[] = ["buy", "take", "log"];

    if (!parsed) {
      console.error("[/api/distill] Failed to parse JSON from sarvam-105b:", content);
      return NextResponse.json(
        { error: "Could not parse structured distillation output from sarvam-105b." },
        { status: 502 }
      );
    }

    const rawKind = String(parsed.kind ?? "document");
    const kind: ScanKind = allowedKinds.includes(rawKind as ScanKind)
      ? (rawKind as ScanKind)
      : "document";

    const rawIntent = String(parsed.suggestedIntent ?? "take");
    const suggestedIntent: LabelIntent = allowedIntents.includes(rawIntent as LabelIntent)
      ? (rawIntent as LabelIntent)
      : "take";

    const itemLabel =
      typeof parsed.itemLabel === "string" ? parsed.itemLabel.trim().slice(0, 80) : "";
    const cleanMarkdown =
      typeof parsed.cleanMarkdown === "string" && parsed.cleanMarkdown.trim().length > 0
        ? parsed.cleanMarkdown.trim()
        : rawMarkdown;
    const detailsSummary =
      typeof parsed.detailsSummary === "string" ? parsed.detailsSummary.trim() : "";

    const result: DistillResult = {
      kind,
      itemLabel,
      cleanMarkdown,
      detailsSummary,
      suggestedIntent,
    };

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to distill scanned text.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
