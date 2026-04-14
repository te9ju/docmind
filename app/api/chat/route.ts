/**
 * app/api/chat/route.ts — POST chat message via RAG pipeline
 *
 * POST /api/chat
 * Body: { agent_id: string, message: string, history?: [...] }
 *
 * This is the most important API route — it runs the full RAG pipeline:
 *   1. Embed the user's question
 *   2. Retrieve top-5 relevant doc chunks via pgvector
 *   3. Build a context-stuffed prompt
 *   4. Call Ollama chat model
 *   5. Return the answer + source citations
 *
 * Why not stream?
 *   Streaming responses in Next.js App Router use the Edge Runtime and
 *   Web Streams API. Ollama supports streaming, but it makes the
 *   client code more complex. For v1, we return the full response at once.
 *   The trade-off: slightly longer perceived latency, but simpler code.
 *   To add streaming later: use model.generateContentStream() and
 *   return a ReadableStream via new Response().
 *
 * No auth required: Chat is a public feature — anyone can chat with any agent.
 * The agent_id in the request body scopes the search to that agent's docs.
 */

import { NextRequest, NextResponse } from "next/server";
import { runRAGPipeline } from "@/lib/rag";
import { supabaseAdmin } from "@/lib/supabase";
import type { ChatRequest } from "@/lib/types";

export async function POST(request: NextRequest) {
  const body: ChatRequest = await request.json();

  // Validate input
  if (!body.agent_id || !body.message?.trim()) {
    return NextResponse.json(
      { error: "agent_id and message are required" },
      { status: 400 }
    );
  }

  // Verify the agent exists and is ready (not still indexing)
  const { data: agent, error: agentError } = await supabaseAdmin
    .from("agents")
    .select("id, status, name")
    .eq("id", body.agent_id)
    .single();

  if (agentError || !agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 });
  }

  if (agent.status !== "ready") {
    return NextResponse.json(
      {
        error: "This agent is not ready yet. Please wait for indexing to complete.",
      },
      { status: 409 } // 409 Conflict — resource exists but is in wrong state
    );
  }

  try {
    // Run the full RAG pipeline (retrieve → prompt → generate)
    const { answer, sources } = await runRAGPipeline(
      body.message,
      body.agent_id,
      body.history ?? []
    );

    // Increment chat_count — fire and forget, don't fail the request over stats
    void supabaseAdmin.rpc("increment_agent_chat_count", {
      agent_id: body.agent_id,
    });

    return NextResponse.json({ answer, sources });
  } catch (err) {
    console.error("[chat/route] RAG pipeline error:", err);
    return NextResponse.json(
      { error: "Failed to generate response. Please try again." },
      { status: 500 }
    );
  }
}
