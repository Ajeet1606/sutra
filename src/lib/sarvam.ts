import { NextResponse } from "next/server";

export const SARVAM_BASE_URL = "https://api.sarvam.ai";

export function getSarvamApiKey(): string | null {
  const key = process.env.SARVAM_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function missingKeyResponse() {
  return NextResponse.json(
    {
      error:
        "SARVAM_API_KEY is not configured. Add it to your .env.local file and restart the dev server.",
      code: "MISSING_API_KEY",
    },
    { status: 503 }
  );
}

export function sarvamHeaders(apiKey: string, extra?: Record<string, string>) {
  return {
    "api-subscription-key": apiKey,
    ...extra,
  };
}

export async function parseSarvamError(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  try {
    const json = JSON.parse(text) as { error?: { message?: string } | string; message?: string; detail?: string };
    if (typeof json.error === "string") return json.error;
    if (json.error && typeof json.error.message === "string") return json.error.message;
    if (json.message) return json.message;
    if (json.detail) return json.detail;
  } catch {
    // Plain text error body
  }
  return text || `Sarvam API returned HTTP ${res.status}`;
}
