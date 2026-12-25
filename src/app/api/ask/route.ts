import { NextRequest, NextResponse } from "next/server";
import {
  SARVAM_BASE_URL,
  getSarvamApiKey,
  missingKeyResponse,
  parseSarvamError,
  sarvamHeaders,
} from "@/lib/sarvam";

interface ContextNote {
  id: string;
  title: string;
  cleanText: string;
  extractedDetails?: string;
  category: string;
  memoryTier: "ephemeral" | "episodic" | "evergreen";
  createdAt: number;
  timestampLabel: string;
}

export async function POST(request: NextRequest) {
  const apiKey = getSarvamApiKey();
  if (!apiKey) return missingKeyResponse();

  let body: { query?: string; notes?: ContextNote[] };
  try {
    body = (await request.json()) as { query?: string; notes?: ContextNote[] };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const query = body.query?.trim();
  if (!query) {
    return NextResponse.json({ error: "Query is required." }, { status: 400 });
  }

  // Strictly enforce memory lifecycle rule: exclude ephemeral chores from /api/ask context
  // and weight evergreen notes highest.
  const eligible = (Array.isArray(body.notes) ? body.notes : [])
    .filter((n) => n.memoryTier === "evergreen" || n.memoryTier === "episodic")
    .sort((a, b) => {
      if (a.memoryTier !== b.memoryTier) {
        return a.memoryTier === "evergreen" ? -1 : 1;
      }
      return b.createdAt - a.createdAt;
    });

  const formattedContext =
    eligible.length === 0
      ? "No evergreen or episodic notes are stored yet."
      : eligible
          .map((n) => {
            const details = n.extractedDetails?.trim()
              ? `\nExtracted details: ${n.extractedDetails.trim().slice(0, 700)}`
              : "";
            return `[${n.memoryTier.toUpperCase()} | ${n.category} | Cite as: [Note · ${n.timestampLabel}] | id:${n.id}]\nTitle: ${n.title}\n${n.cleanText}${details}`;
          })
          .join("\n\n---\n\n");

  const systemPrompt = [
    `You are Sutra, a calm, concise personal notes assistant. Today is ${new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "short", day: "numeric" })}.`,
    "Answer the user's question strictly using the provided evergreen and episodic notes (ephemeral chores are excluded by design).",
    "Whenever you reference a fact from a note, include an inline citation formatted exactly as [Note · <timestampLabel>] matching the note's 'Cite as:' label.",
    "Keep answers crisp, grounded, and editorial—no hype or filler.",
    "If the notes don't contain the answer, say so calmly in one sentence.",
    "",
    "NOTES CONTEXT:",
    formattedContext,
  ].join("\n");

  try {
    const res = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
      method: "POST",
      headers: sarvamHeaders(apiKey, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        model: "sarvam-105b",
        reasoning_effort: "none",
        stream: true,
        temperature: 0.3,
        max_tokens: 1200,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: query },
        ],
      }),
    });

    if (!res.ok) {
      const errMsg = await parseSarvamError(res);
      return NextResponse.json({ error: errMsg }, { status: res.status });
    }

    if (!res.body) {
      return NextResponse.json({ error: "Empty response stream from Sarvam 105B." }, { status: 502 });
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const upstream = res.body.getReader();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let buffer = "";
        try {
          while (true) {
            const { value, done } = await upstream.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line || !line.startsWith("data:")) continue;
              const payload = line.slice(5).trim();
              if (payload === "[DONE]") {
                controller.close();
                return;
              }
              try {
                const parsed = JSON.parse(payload) as {
                  choices?: Array<{ delta?: { content?: string } }>;
                };
                const token = parsed.choices?.[0]?.delta?.content;
                if (token) {
                  controller.enqueue(encoder.encode(token));
                }
              } catch {
                // Skip malformed SSE chunks
              }
            }
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        } finally {
          upstream.releaseLock();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reach Sarvam 105B API.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
