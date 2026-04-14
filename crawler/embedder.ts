/**
 * crawler/embedder.ts — Text chunking + embedding + vector storage
 *
 * This file takes a single documentation page (URL + title + content) and:
 *   1. Splits the content into overlapping chunks (~500 tokens each)
 *   2. Batch-embeds all chunks using nomic-embed-text (via Ollama)
 *   3. Upserts the chunks + their embedding vectors into Supabase
 *
 * This is called by crawlee-runner.ts once per page.
 *
 * ─── CHUNKING STRATEGY EXPLAINED ───────────────────────────────────────────
 *
 * WHY CHUNK?
 *   An LLM has a limited context window. If we stored full documentation pages
 *   as single vectors, we'd have two problems:
 *     1. A 10,000-word page would be one giant embedding — the vector would
 *        "average out" the semantics and be less precise for specific topics.
 *     2. When we retrieve that chunk and put it in the prompt, we'd exceed
 *        the context window.
 *   Chunking solves both: small chunks = precise embeddings = relevant retrieval.
 *
 * WHY ~500 TOKENS?
 *   - Too small (50 tokens): Each chunk is a sentence fragment, lacks context.
 *   - Too large (2000 tokens): Embeds average out; harder to retrieve precisely.
 *   - 500 tokens (≈ 2000 characters) covers 1-3 paragraphs — one coherent concept.
 *   This is the community standard for technical documentation RAG.
 *
 * WHY OVERLAP?
 *   Imagine a code example that spans a chunk boundary:
 *     Chunk 1: "...To authenticate, call the signIn function. Here is the code:"
 *     Chunk 2: "const user = await signIn(email, pass); // returned User object..."
 *
 *   Without overlap, a user asking "how do I use signIn?" might only get chunk 2,
 *   which lacks the explanation context. With overlap (chunk 2 starts 50 tokens
 *   before the end of chunk 1), both chunks contain the full code+explanation.
 *   Overlap creates redundancy on purpose: better retrieval recall.
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

import { embedDocumentBatch } from "@/lib/ollama";
import { supabaseAdmin } from "@/lib/supabase";

// Chunk parameters — tuned for technical documentation
const CHUNK_SIZE_CHARS = 2000;   // ~500 tokens (1 token ≈ 4 chars in English)
const CHUNK_OVERLAP_CHARS = 200; // ~50 tokens of overlap between adjacent chunks

/**
 * Splits a long text into overlapping chunks.
 *
 * Our splitting strategy:
 *   1. Try to split on paragraph boundaries (double newlines) first.
 *      This keeps semantic units together.
 *   2. If a paragraph is longer than CHUNK_SIZE_CHARS, split it
 *      on sentence boundaries (". ").
 *   3. If a sentence is still too long, split on word boundaries.
 *
 * The overlap is handled by including the last CHUNK_OVERLAP_CHARS of
 * the previous chunk at the start of the next chunk.
 *
 * Returns an array of text strings, each ≤ CHUNK_SIZE_CHARS.
 */
function chunkText(text: string): string[] {
  if (text.length <= CHUNK_SIZE_CHARS) {
    return [text]; // Short page — one chunk is enough
  }

  const chunks: string[] = [];

  // Split into paragraphs first (double newlines or single newlines)
  const paragraphs = text
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  let currentChunk = "";

  for (const paragraph of paragraphs) {
    // If adding this paragraph doesn't exceed the limit, add it
    if (currentChunk.length + paragraph.length + 2 <= CHUNK_SIZE_CHARS) {
      currentChunk += (currentChunk ? "\n\n" : "") + paragraph;
    } else {
      // Save the current chunk and start a new one
      if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
      }

      // If the paragraph itself is larger than the chunk size,
      // we need to split it further (e.g., a large code block)
      if (paragraph.length > CHUNK_SIZE_CHARS) {
        const subChunks = splitLargeParagraph(paragraph);
        chunks.push(...subChunks.slice(0, -1)); // Add all but the last
        // Start the new chunk with the last sub-chunk
        currentChunk = subChunks[subChunks.length - 1] || "";
      } else {
        // Start new chunk with overlap from the previous chunk
        const overlap = currentChunk.slice(-CHUNK_OVERLAP_CHARS);
        currentChunk = overlap ? overlap + "\n\n" + paragraph : paragraph;
      }
    }
  }

  // Don't forget the last chunk
  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
}

/**
 * Splits a single large paragraph (e.g., a long code block) into chunks.
 * Falls back to word-boundary splitting when sentence splitting isn't available.
 */
function splitLargeParagraph(text: string): string[] {
  const chunks: string[] = [];
  let start = 0;

  while (start < text.length) {
    // Find a good break point: prefer ending at a sentence (". ") or word
    let end = start + CHUNK_SIZE_CHARS;

    if (end >= text.length) {
      chunks.push(text.slice(start).trim());
      break;
    }

    // Look backwards for a sentence boundary
    const sentenceEnd = text.lastIndexOf(". ", end);
    if (sentenceEnd > start + CHUNK_SIZE_CHARS / 2) {
      end = sentenceEnd + 2; // Include the ". "
    } else {
      // Look backwards for a word boundary
      const wordEnd = text.lastIndexOf(" ", end);
      if (wordEnd > start) end = wordEnd + 1;
    }

    chunks.push(text.slice(start, end).trim());

    // Next chunk starts with overlap from the end of this chunk
    start = Math.max(start + 1, end - CHUNK_OVERLAP_CHARS);
  }

  return chunks;
}

/**
 * The main function: chunks a page, embeds the chunks, and stores them.
 *
 * @param agentId  The agent this page belongs to
 * @param url      The page URL (for source citation)
 * @param title    The page <title> or extracted heading
 * @param content  The cleaned text content of the page
 */
export async function embedAndStorePage(
  agentId: string,
  url: string,
  title: string,
  content: string
): Promise<void> {
  // Step 1: Split the content into chunks
  const chunks = chunkText(content);
  console.log(
    `[Embedder] ${url}: ${content.length} chars → ${chunks.length} chunks`
  );

  if (chunks.length === 0) return;

  // Step 2: Batch-embed all chunks.
  // We embed ALL chunks from this page in one batch call.
  const embeddings = await embedDocumentBatch(chunks);

  // Step 3: Prepare the rows for insertion
  const rows = chunks.map((chunkContent, index) => ({
    agent_id: agentId,
    url,
    title,
    content: chunkContent,
    chunk_index: index,
    // Supabase expects pgvector in the format "[0.1, 0.2, ...]" as a string
    // when using the REST API, OR as a raw number[] array.
    // The @supabase/supabase-js client handles the conversion automatically.
    embedding: embeddings[index],
  }));

  // Step 4: Upsert into Supabase.
  // We use upsert instead of insert because:
  //   - On re-crawl, the same URL might be crawled again.
  //   - We don't want duplicate chunks for the same URL.
  //   - There's no natural unique key on (agent_id, url, chunk_index),
  //     but we can treat the combination as idempotent by deleting first.
  //
  // IMPORTANT: We delete existing chunks for this URL before inserting new ones.
  // This handles cases where a page's content changed (re-crawl scenario).
  await supabaseAdmin
    .from("documents")
    .delete()
    .eq("agent_id", agentId)
    .eq("url", url);

  // Insert in batches of 50 to avoid Supabase's request size limits
  const BATCH_SIZE = 50;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const { error } = await supabaseAdmin.from("documents").insert(batch);

    if (error) {
      console.error(
        `[Embedder] Failed to insert chunks for ${url}:`,
        error.message
      );
      // Don't throw — log the error and continue with other pages
    }
  }

  console.log(`[Embedder] Stored ${chunks.length} chunks for ${url}`);
}
