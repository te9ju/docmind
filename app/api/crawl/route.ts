/**
 * app/api/crawl/route.ts — POST trigger crawl for an agent
 *
 * POST /api/crawl
 * Body: { agent_id: string, doc_url: string }
 *
 * IMPORTANT: Vercel's serverless functions have a default 60-second timeout.
 * A full documentation crawl can take 5-15 minutes. This presents a challenge.
 *
 * OUR APPROACH (for learning/development):
 *   We run the crawler inline in this API route but return a 202 Accepted
 *   response immediately while the crawl continues in the background.
 *   This works on Vercel if you set `maxDuration: 300` (Pro plan) or
 *   use a background job service.
 *
 * FOR PRODUCTION, you'd use one of:
 *   1. Vercel Background Functions (maxDuration: 800s on Pro)
 *   2. Supabase Edge Functions with Deno runtime (longer timeout)
 *   3. A dedicated job queue (Inngest, Trigger.dev, BullMQ)
 *   4. A long-running server (Railway, Render) that runs the crawler
 *
 * For now, we use dynamic import of the crawler so it only loads in
 * Node.js runtime (not the Edge runtime), and we kick it off async.
 */

import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import type { CrawlRequest } from "@/lib/types";

// Tell Next.js this route uses the Node.js runtime (not Edge)
// Required because Playwright/Crawlee need Node.js APIs
export const runtime = "nodejs";

// Extend the timeout to 300 seconds (5 minutes) on Vercel Pro
// Remove this if you're on Vercel Hobby (max 60s)
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const body: CrawlRequest = await request.json();

  if (!body.agent_id || !body.doc_url) {
    return NextResponse.json(
      { error: "agent_id and doc_url are required" },
      { status: 400 }
    );
  }

  // Validate the agent exists
  const { data: agent } = await supabaseAdmin
    .from("agents")
    .select("id, status")
    .eq("id", body.agent_id)
    .single();

  if (!agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 });
  }

  // Reset agent to indexing state (handles re-crawl case)
  await supabaseAdmin
    .from("agents")
    .update({ status: "indexing", page_count: 0 })
    .eq("id", body.agent_id);

  // Delete existing documents for this agent (re-crawl starts fresh)
  if (agent.status === "ready" || agent.status === "outdated") {
    await supabaseAdmin
      .from("documents")
      .delete()
      .eq("agent_id", body.agent_id);
  }

  /*
   * Start the crawl asynchronously.
   * We use dynamic import so the heavy Playwright/Crawlee modules are only
   * loaded when this route is actually called.
   *
   * IMPORTANT: We do NOT await this promise. The crawl runs in the background
   * and updates the agent record when done. The client polls /api/agents/:id.
   *
   * If the server process exits before the crawl finishes (e.g., Vercel cold start),
   * the agent will be stuck in 'indexing'. For production, use a job queue.
   */
  import("@/crawler/crawlee-runner")
    .then(({ runCrawler }) => {
      return runCrawler(body.agent_id, body.doc_url);
    })
    .catch((err) => {
      console.error(`[crawl/route] Crawler failed for agent ${body.agent_id}:`, err);
      // Update agent to error state so the UI doesn't wait forever
      supabaseAdmin
        .from("agents")
        .update({ status: "outdated" })
        .eq("id", body.agent_id)
        .then(() => {});
    });

  // Return 202 Accepted immediately — crawl is running in the background
  return NextResponse.json(
    {
      message: "Crawl started",
      agent_id: body.agent_id,
    },
    { status: 202 }
  );
}
