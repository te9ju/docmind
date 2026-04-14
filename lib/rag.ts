/**
 * lib/rag.ts — Retrieval-Augmented Generation Pipeline
 *
 * RAG stands for Retrieval-Augmented Generation. Here's the problem it solves:
 *
 * PROBLEM: An LLM is trained on public data up to a cutoff date. It knows
 *   nothing about your internal docs, API v3 changes, or private SDK updates.
 *   If you just ask it "How do I use the Stripe Payment Intent API?", it'll
 *   answer based on its training data — which might be stale or wrong.
 *
 * SOLUTION: Before asking the LLM anything, we:
 *   1. Embed the user's question into a vector.
 *   2. Search the database for the most semantically similar documentation chunks
 *      (these chunks ARE the official, up-to-date docs we crawled).
 *   3. Stuff those chunks into the LLM's prompt as context.
 *   4. Tell the LLM: "Answer the question using ONLY this context."
 *
 * The LLM now acts as a smart formatter/reasoner over authoritative content,
 * rather than guessing from training data.
 *
 * FLOW:
 *   user question
 *     → embedQuery()               [lib/ollama.ts]
 *     → match_documents() RPC      [Supabase pgvector]
 *     → buildPrompt()              [this file]
 *     → generateAnswer()           [lib/ollama.ts]
 *     → { answer, sources }        [returned to API route]
 */

import { embedQuery, generateAnswer } from "./ollama";
import { supabaseAdmin } from "./supabase";
import type { MatchedChunk } from "./types";

// ─── Step 1: Retrieve relevant chunks ─────────────────────────────────────────

/**
 * Takes a user's question and an agent ID, and returns the top-K most
 * semantically similar document chunks from that agent's knowledge base.
 *
 * This calls the `match_documents` Postgres RPC function defined in schema.sql.
 *
 * @param question    The user's raw text question
 * @param agentId     Which agent's docs to search
 * @param matchCount  How many chunks to return (default: 5)
 */
export async function retrieveRelevantChunks(
  question: string,
  agentId: string,
  matchCount: number = 5
): Promise<MatchedChunk[]> {
  // Step 1a: Embed the question into a 768-dimensional vector.
  const questionEmbedding = await embedQuery(question);

  // Step 1b: Call the pgvector similarity search RPC.
  // The `<=>` cosine distance operator in match_documents uses the HNSW index.
  const { data, error } = await supabaseAdmin.rpc("match_documents", {
    query_embedding: questionEmbedding,
    filter_agent_id: agentId,
    match_count: matchCount,
    match_threshold: 0.5, // Lowered threshold for better recall on technical docs
  });

  if (error) {
    console.error("[RAG] match_documents RPC error:", error);
    throw new Error(`Vector search failed: ${error.message}`);
  }

  return (data as MatchedChunk[]) ?? [];
}

// ─── Step 2: Build the prompt ─────────────────────────────────────────────────

/**
 * Assembles the "context-stuffed" prompt from retrieved chunks.
 *
 * WHY THIS FORMAT?
 *   We use a numbered source list so:
 *   - The LLM knows exactly where each piece of information came from.
 *   - We can attribute answers to specific docs in the UI.
 *   - The model is less likely to hallucinate when sources are explicit.
 *
 * The prompt structure is deliberately simple and unambiguous:
 *   [CONTEXT from the docs]
 *   [QUESTION from the user]
 *   [INSTRUCTION: answer from context only]
 */
function buildPrompt(question: string, chunks: MatchedChunk[]): string {
  if (chunks.length === 0) {
    // Fallback when no relevant chunks are found.
    // We still ask the model, but tell it the situation.
    return `No relevant documentation was found for this question.

Question: ${question}

Please inform the user that you couldn't find relevant documentation for their question.`;
  }

  // Format each chunk as a numbered source with its URL
  const contextBlock = chunks
    .map((chunk, index) => {
      const sourceLabel = `[Source ${index + 1}]: ${chunk.title || chunk.url}`;
      return `${sourceLabel}\n${chunk.content}`;
    })
    .join("\n\n---\n\n");

  return `Here is the relevant documentation context:

${contextBlock}

---

Question: ${question}

Please answer the question based strictly on the documentation context above.
If code examples are relevant, include them. Cite which source(s) you used.`;
}

// ─── Step 3: Generate the answer ──────────────────────────────────────────────

/**
 * The main RAG function. Takes a question + agent ID, runs the full
 * retrieve → prompt → generate pipeline, and returns the answer + sources.
 *
 * @param question  The user's raw question text
 * @param agentId   The agent whose docs to search
 * @param history   Optional prior conversation turns (for multi-turn chat)
 *
 * HISTORY FORMAT:
 *   Alternating user/assistant turns passed to the Ollama chat model.
 *   Provides conversation context — useful when the user says "what about
 *   the second parameter?" referring to a previous response.
 */
export async function runRAGPipeline(
  question: string,
  agentId: string,
  history: Array<{ role: "user" | "assistant"; content: string }> = []
): Promise<{ answer: string; sources: MatchedChunk[] }> {
  // ── Retrieve ──────────────────────────────────────────────────────────────
  console.log(`[RAG] Retrieving chunks for agent ${agentId}...`);
  const chunks = await retrieveRelevantChunks(question, agentId);
  console.log(`[RAG] Found ${chunks.length} relevant chunks.`);

  // ── Prompt ────────────────────────────────────────────────────────────────
  const prompt = buildPrompt(question, chunks);

  // ── Generate ──────────────────────────────────────────────────────────────
  const answer = await generateAnswer(prompt, history);

  return {
    answer,
    // Deduplicate sources by URL — multiple chunks from the same page should
    // show as one source link, not three identical links.
    sources: deduplicateByUrl(chunks),
  };
}

// ─── Helper ───────────────────────────────────────────────────────────────────

/**
 * Removes duplicate chunks that came from the same URL.
 * Keeps the chunk with the highest similarity score for each URL.
 */
function deduplicateByUrl(chunks: MatchedChunk[]): MatchedChunk[] {
  const seen = new Map<string, MatchedChunk>();
  for (const chunk of chunks) {
    const existing = seen.get(chunk.url);
    if (!existing || chunk.similarity > existing.similarity) {
      seen.set(chunk.url, chunk);
    }
  }
  return Array.from(seen.values());
}
