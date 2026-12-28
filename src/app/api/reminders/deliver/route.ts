import { verifySignatureAppRouter } from "@upstash/qstash/nextjs";
import { NextResponse } from "next/server";
import { sendNotification, setVapidDetails, type PushSubscription } from "web-push";

export const runtime = "nodejs";

interface DeliverPayload {
  subscription: PushSubscription;
  title?: string;
  body?: string;
  url?: string;
}

function isLocalQStash(): boolean {
  const url = process.env.QSTASH_URL?.trim() || "";
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(url);
}

async function handler(request: Request) {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:hello@sutra.app";

  if (!publicKey || !privateKey) {
    return NextResponse.json({ error: "VAPID keys not configured." }, { status: 503 });
  }

  try {
    setVapidDetails(subject, publicKey, privateKey);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid VAPID configuration.";
    console.error("[/api/reminders/deliver] setVapidDetails failed:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }

  let payload: DeliverPayload;
  try {
    payload = (await request.json()) as DeliverPayload;
  } catch {
    return NextResponse.json({ error: "Invalid delivery payload." }, { status: 400 });
  }

  if (!payload.subscription?.endpoint) {
    return NextResponse.json({ error: "Missing subscription endpoint." }, { status: 400 });
  }

  try {
    const result = await sendNotification(
      payload.subscription,
      JSON.stringify({
        title: payload.title || "Sutra Reminder",
        body: payload.body || "Tap to open your note in Sutra.",
        url: payload.url || "/",
      }),
      {
        urgency: "high",
        TTL: 86400,
      }
    );
    console.log("[/api/reminders/deliver] push accepted:", result.statusCode);
    return NextResponse.json({ delivered: true, statusCode: result.statusCode });
  } catch (err) {
    const statusCode =
      typeof err === "object" && err !== null && "statusCode" in err
        ? Number((err as { statusCode?: unknown }).statusCode)
        : 500;

    console.error("[/api/reminders/deliver] sendNotification failed:", statusCode, err);

    // Stop QStash retries for expired/unsubscribed browser endpoints
    if (statusCode === 404 || statusCode === 410) {
      return NextResponse.json({ delivered: false, reason: "subscription_expired" });
    }

    const message = err instanceof Error ? err.message : "Failed to send Web Push notification.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY?.trim();
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY?.trim();

  if (!currentSigningKey || !nextSigningKey) {
    return NextResponse.json(
      { error: "QSTASH signing keys are not configured." },
      { status: 503 }
    );
  }

  const verifiedHandler = verifySignatureAppRouter(handler, {
    currentSigningKey,
    nextSigningKey,
    devMode: isLocalQStash(),
  });

  try {
    return await verifiedHandler(request);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Signature verification failed.";
    console.error("[/api/reminders/deliver] verification error:", message);
    return NextResponse.json({ error: message }, { status: 403 });
  }
}
