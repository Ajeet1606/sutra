import { Client } from "@upstash/qstash";
import { NextRequest, NextResponse } from "next/server";

function isLocalQStash(): boolean {
  const url = process.env.QSTASH_URL?.trim() || "";
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(url);
}

function getQStashClient(): Client | null {
  const token = process.env.QSTASH_TOKEN?.trim();
  if (!token) return null;
  const baseUrl = process.env.QSTASH_URL?.trim();
  return new Client(baseUrl ? { token, baseUrl } : { token });
}

function getAppBaseUrl(request: NextRequest): string {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  const origin = request.headers.get("origin")?.trim().replace(/\/+$/, "");
  if (origin) return origin;
  return "";
}

function isPushBackendConfigured(): { ok: true } | { ok: false; missing: string[] } {
  const missing: string[] = [];
  if (!process.env.QSTASH_TOKEN?.trim()) missing.push("QSTASH_TOKEN");
  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()) {
    missing.push("NEXT_PUBLIC_VAPID_PUBLIC_KEY");
  }
  if (!process.env.VAPID_PRIVATE_KEY?.trim()) missing.push("VAPID_PRIVATE_KEY");
  return missing.length === 0 ? { ok: true } : { ok: false, missing };
}

export async function POST(request: NextRequest) {
  const config = isPushBackendConfigured();
  if (!config.ok) {
    return NextResponse.json(
      {
        error: `Push notifications are not configured yet (missing ${config.missing.join(
          ", "
        )}). Use Google Calendar or .ics below.`,
        code: "PUSH_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  const qstash = getQStashClient();
  if (!qstash) {
    return NextResponse.json({ error: "QStash client unavailable." }, { status: 503 });
  }

  const baseUrl = getAppBaseUrl(request);
  const localMode = isLocalQStash();
  const isValidBaseUrl =
    baseUrl.startsWith("https://") ||
    (localMode && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(baseUrl));

  if (!baseUrl || !isValidBaseUrl) {
    return NextResponse.json(
      {
        error:
          "QStash needs a public HTTPS APP_URL (e.g. your Vercel deployment) — or run QStash local dev with QSTASH_URL=http://127.0.0.1:8080.",
        code: "HTTPS_APP_URL_REQUIRED",
      },
      { status: 503 }
    );
  }

  let body: {
    subscription?: PushSubscriptionJSON;
    title?: string;
    body?: string;
    noteId?: string;
    fireAtMs?: number;
    previousMessageId?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.subscription?.endpoint) {
    return NextResponse.json({ error: "Valid push subscription is required." }, { status: 400 });
  }

  const fireAtMs = Number(body.fireAtMs);
  if (!Number.isFinite(fireAtMs) || fireAtMs <= Date.now()) {
    return NextResponse.json(
      { error: "Please choose a reminder time in the future." },
      { status: 400 }
    );
  }

  // Cancel any previous scheduled push for this note when rescheduling
  if (body.previousMessageId) {
    try {
      await qstash.messages.delete(body.previousMessageId);
    } catch {
      // Ignore if already delivered or expired
    }
  }

  try {
    const deliverUrl = `${baseUrl}/api/reminders/deliver`;
    const notBeforeSec = Math.floor(fireAtMs / 1000);
    const title = (body.title || "Sutra Reminder").trim().slice(0, 100);
    const notificationBody = (body.body || "Tap to open your note in Sutra.").trim().slice(0, 180);
    const targetUrl = body.noteId ? `/notes/${encodeURIComponent(body.noteId)}` : "/";

    const published = await qstash.publishJSON({
      url: deliverUrl,
      notBefore: notBeforeSec,
      retries: 2,
      body: {
        subscription: body.subscription,
        title,
        body: notificationBody,
        url: targetUrl,
      },
    });

    return NextResponse.json({ messageId: published.messageId });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to schedule push reminder.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function DELETE(request: NextRequest) {
  const qstash = getQStashClient();
  if (!qstash) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  let body: { messageId?: string };
  try {
    body = (await request.json()) as { messageId?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.messageId) {
    return NextResponse.json({ error: "messageId is required." }, { status: 400 });
  }

  try {
    await qstash.messages.delete(body.messageId);
  } catch {
    // Already delivered or expired — treat as cancelled
  }

  return NextResponse.json({ ok: true });
}
