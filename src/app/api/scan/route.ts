import { NextRequest, NextResponse } from "next/server";
import {
  SARVAM_BASE_URL,
  getSarvamApiKey,
  missingKeyResponse,
  parseSarvamError,
  sarvamHeaders,
} from "@/lib/sarvam";

interface DocBlock {
  text?: string;
  tag?: string;
  reading_order?: number;
}

interface DocPage {
  page_number?: number;
  blocks?: DocBlock[];
}

interface DocResultsResponse {
  documents?: Array<{
    pages?: DocPage[];
  }>;
  markdown?: string;
  text?: string;
}

function blocksToMarkdown(results: DocResultsResponse): {
  extractedMarkdown: string;
  pageCount: number;
} {
  if (typeof results.markdown === "string" && results.markdown.trim().length > 0) {
    return { extractedMarkdown: results.markdown.trim(), pageCount: 1 };
  }

  const pages: DocPage[] = [];
  for (const doc of results.documents ?? []) {
    for (const page of doc.pages ?? []) {
      pages.push(page);
    }
  }

  if (pages.length === 0) {
    const fallback = (results.text ?? "").trim();
    return { extractedMarkdown: fallback, pageCount: fallback ? 1 : 0 };
  }

  const sections: string[] = [];
  for (const page of pages) {
    const sorted = [...(page.blocks ?? [])].sort(
      (a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0)
    );
    const lines: string[] = [];
    for (const block of sorted) {
      const txt = (block.text ?? "").trim();
      if (!txt) continue;
      const tag = (block.tag ?? "").toLowerCase();
      if (tag.includes("title") || tag === "h1") {
        lines.push(`# ${txt}`);
      } else if (tag.includes("heading") || tag === "h2" || tag === "section_header") {
        lines.push(`## ${txt}`);
      } else if (tag.includes("list") || tag.includes("bullet")) {
        lines.push(txt.startsWith("-") || txt.startsWith("•") ? txt : `- ${txt}`);
      } else if (tag.includes("quote")) {
        lines.push(`> ${txt}`);
      } else {
        lines.push(txt);
      }
    }
    if (lines.length > 0) {
      sections.push(lines.join("\n\n"));
    }
  }

  return {
    extractedMarkdown: sections.join("\n\n---\n\n").trim(),
    pageCount: pages.length,
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

  const file = formData.get("file");
  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json({ error: "Image or document file is required." }, { status: 400 });
  }

  const language = (formData.get("language") as string | null) || "en-IN";
  const outbound = new FormData();
  const filename = file instanceof File && file.name ? file.name : "scan.jpg";
  outbound.append("file", file, filename);
  outbound.append("language", language === "auto" ? "en-IN" : language);
  outbound.append("output_format", "json");

  try {
    const submitRes = await fetch(`${SARVAM_BASE_URL}/doc-ai/v1/job/parse`, {
      method: "POST",
      headers: sarvamHeaders(apiKey),
      body: outbound,
    });

    if (!submitRes.ok) {
      const errMsg = await parseSarvamError(submitRes);
      return NextResponse.json({ error: errMsg }, { status: submitRes.status });
    }

    const submitData = (await submitRes.json()) as { job_id?: string; status?: string };
    const jobId = submitData.job_id;
    if (!jobId) {
      return NextResponse.json(
        { error: "Sarvam Document AI did not return a job_id." },
        { status: 502 }
      );
    }

    // Poll until completed or failed (max ~45 seconds)
    let completed = submitData.status === "completed";
    for (let attempt = 0; attempt < 22 && !completed; attempt++) {
      await sleep(attempt < 5 ? 1200 : 2000);
      const statusRes = await fetch(
        `${SARVAM_BASE_URL}/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`,
        {
          headers: sarvamHeaders(apiKey),
        }
      );
      if (!statusRes.ok) {
        const errMsg = await parseSarvamError(statusRes);
        return NextResponse.json({ error: errMsg }, { status: statusRes.status });
      }
      const statusData = (await statusRes.json()) as { status?: string; error?: string };
      if (statusData.status === "completed" || statusData.status === "partially_completed") {
        completed = true;
      } else if (statusData.status === "failed") {
        return NextResponse.json(
          { error: statusData.error || "Document AI parse job failed." },
          { status: 502 }
        );
      }
    }

    if (!completed) {
      return NextResponse.json(
        { error: "Document AI parse job timed out. Please try a clearer or smaller image." },
        { status: 504 }
      );
    }

    const resultsRes = await fetch(
      `${SARVAM_BASE_URL}/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`,
      {
        headers: sarvamHeaders(apiKey),
      }
    );
    if (!resultsRes.ok) {
      const errMsg = await parseSarvamError(resultsRes);
      return NextResponse.json({ error: errMsg }, { status: resultsRes.status });
    }

    const results = (await resultsRes.json()) as DocResultsResponse;
    const { extractedMarkdown, pageCount } = blocksToMarkdown(results);

    return NextResponse.json({
      extractedMarkdown: extractedMarkdown || "No readable text detected on this page.",
      pageCount: pageCount || 1,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reach Sarvam Document AI.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
