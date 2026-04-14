/**
 * app/api/ingest/route.ts — POST ingest uploaded documentation files
 *
 * POST /api/ingest
 * Body: multipart/form-data  { agent_id: string, files: File[] }
 *
 * Accepts PDF and Markdown/plain-text files, extracts their text content,
 * and feeds it into the same embedder pipeline used by the crawler.
 * No files are stored — they are processed in-memory and discarded.
 *
 * FIRE-AND-FORGET:
 *   Like /api/crawl, we read all file data into memory eagerly, return 202
 *   immediately, then process in the background. The client polls
 *   GET /api/agents/:id to watch page_count and status update.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { embedAndStorePage } from "@/crawler/embedder";

export const runtime = "nodejs";
export const maxDuration = 300;

// ─── Text extraction ──────────────────────────────────────────────────────────

async function extractPdfText(buffer: Buffer): Promise<string> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pdfParse = require("pdf-parse") as (
    buffer: Buffer
  ) => Promise<{ text: string }>;
  const result = await pdfParse(buffer);
  return result.text;
}

function extractMarkdownText(text: string): string {
  return (
    text
      // Remove fenced code blocks but keep the code content
      .replace(/```[\w]*\n?([\s\S]*?)```/g, "$1")
      // Remove inline code backticks
      .replace(/`([^`]+)`/g, "$1")
      // Remove ATX headings markers (keep the heading text)
      .replace(/^#{1,6}\s+/gm, "")
      // Remove bold/italic markers
      .replace(/\*{1,3}([^*]+)\*{1,3}/g, "$1")
      .replace(/_{1,3}([^_]+)_{1,3}/g, "$1")
      // Convert links to just their label text
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      // Remove images
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
      // Remove horizontal rules
      .replace(/^[-*_]{3,}\s*$/gm, "")
      // Remove blockquote markers
      .replace(/^>\s?/gm, "")
      .trim()
  );
}

async function extractText(
  name: string,
  mimeType: string,
  buffer: Buffer
): Promise<string> {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";

  if (mimeType === "application/pdf" || ext === "pdf") {
    return extractPdfText(buffer);
  }

  const rawText = buffer.toString("utf-8");

  if (["md", "mdx", "markdown"].includes(ext)) {
    return extractMarkdownText(rawText);
  }

  // Plain text fallback (.txt, unknown)
  return rawText;
}

// ─── Route handler ────────────────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const agentId = formData.get("agent_id");

  if (!agentId || typeof agentId !== "string") {
    return NextResponse.json({ error: "agent_id is required" }, { status: 400 });
  }

  const fileEntries = formData.getAll("files") as File[];

  if (fileEntries.length === 0) {
    return NextResponse.json({ error: "At least one file is required" }, { status: 400 });
  }

  // Read all file data into memory NOW, before returning the response.
  // Once we return, the request body is gone — background code can't read it.
  const files = await Promise.all(
    fileEntries.map(async (file) => ({
      name: file.name,
      mimeType: file.type,
      buffer: Buffer.from(await file.arrayBuffer()),
    }))
  );

  // Verify the agent exists
  const { data: agent } = await supabaseAdmin
    .from("agents")
    .select("id, status")
    .eq("id", agentId)
    .single();

  if (!agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 });
  }

  // Reset to indexing state (handles re-ingest)
  await supabaseAdmin
    .from("agents")
    .update({ status: "indexing", page_count: 0 })
    .eq("id", agentId);

  // Delete existing documents for this agent so re-ingest starts fresh
  await supabaseAdmin.from("documents").delete().eq("agent_id", agentId);

  // ── Background processing ──────────────────────────────────────────────────
  (async () => {
    let filesProcessed = 0;

    for (const file of files) {
      try {
        const text = await extractText(file.name, file.mimeType, file.buffer);

        if (text.trim().length < 50) {
          console.log(`[Ingest] Skipping ${file.name} — insufficient content`);
          continue;
        }

        // Use the filename as the URL for source citations in chat responses.
        const fileUrl = `file://${file.name}`;
        const title = file.name.replace(/\.[^.]+$/, ""); // strip extension

        filesProcessed++;

        // Update count before embedding so the progress panel sees it immediately
        await supabaseAdmin
          .from("agents")
          .update({ page_count: filesProcessed })
          .eq("id", agentId);

        await embedAndStorePage(agentId, fileUrl, title, text);

        console.log(`[Ingest] Processed file ${filesProcessed}/${files.length}: ${file.name}`);
      } catch (err) {
        console.error(`[Ingest] Failed to process ${file.name}:`, err);
      }
    }

    // Mark agent as ready
    await supabaseAdmin
      .from("agents")
      .update({
        status: "ready",
        page_count: filesProcessed,
        updated_at: new Date().toISOString(),
      })
      .eq("id", agentId);

    console.log(`[Ingest] Done. ${filesProcessed} files indexed for agent ${agentId}`);
  })().catch((err) => {
    console.error(`[Ingest] Background processing failed for agent ${agentId}:`, err);
    supabaseAdmin
      .from("agents")
      .update({ status: "outdated" })
      .eq("id", agentId)
      .then(() => {});
  });

  return NextResponse.json({ message: "Ingestion started", agent_id: agentId }, { status: 202 });
}
