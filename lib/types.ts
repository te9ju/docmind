/**
 * lib/types.ts — Shared TypeScript types
 *
 * These types mirror the database schema exactly so that our TypeScript
 * code and the database stay in sync. If you add a column to the DB,
 * add it here too.
 *
 * Why separate types file?
 *   TypeScript's real value comes from catching mismatches between what you
 *   expect and what you get. If every file defines its own ad-hoc types,
 *   those guarantees break. A single source of truth forces consistency.
 */

// ─── Agent ────────────────────────────────────────────────────────────────────

/**
 * Represents the lifecycle status of a DocMind agent.
 * - 'indexing'  → crawler is running, agent not yet usable
 * - 'ready'     → all chunks embedded, agent accepts chat
 * - 'outdated'  → source docs have changed, re-crawl recommended
 */
export type AgentStatus = "indexing" | "ready" | "outdated";

/**
 * Maps directly to the `agents` table in Supabase.
 * Every field is optional except id, name, status, and source_type.
 */
export interface Agent {
  id: string;
  name: string;
  description: string | null;
  doc_url: string | null;       // null for file-based agents
  logo_url: string | null;
  source_type: "url" | "file";
  status: AgentStatus;
  page_count: number;
  chat_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * The payload the client sends to POST /api/agents when creating a new agent.
 * This is NOT the full Agent type — it's just what the user fills in.
 */
export interface CreateAgentPayload {
  name: string;
  description?: string;
  doc_url?: string;        // omitted for file-based agents
  logo_url?: string;
  source_type?: "url" | "file";
}

// ─── Document (chunk) ──────────────────────────────────────────────────────────

/**
 * Maps to the `documents` table.
 * We never send the `embedding` vector to the client — it's only used
 * server-side for similarity search.
 */
export interface DocumentChunk {
  id: string;
  agent_id: string;
  url: string;
  title: string | null;
  content: string;
  chunk_index: number;
  created_at: string;
}

/**
 * What match_documents() returns — includes similarity score from pgvector.
 * The similarity is a float from 0.0 (no match) to 1.0 (identical).
 */
export interface MatchedChunk extends DocumentChunk {
  similarity: number;
}

// ─── Chat ─────────────────────────────────────────────────────────────────────

/**
 * A single message in a chat conversation.
 * role: 'user' → sent by the human
 * role: 'assistant' → sent by the AI
 * sources: the document chunks used to generate an assistant response (optional)
 */
export interface ChatMessage {
  id: string;                // client-generated UUID for React key prop
  role: "user" | "assistant";
  content: string;
  sources?: MatchedChunk[];  // only present on assistant messages
  timestamp: Date;
}

/**
 * The request body for POST /api/chat
 */
export interface ChatRequest {
  agent_id: string;
  message: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}

/**
 * The response body from POST /api/chat (non-streaming mode)
 */
export interface ChatResponse {
  answer: string;
  sources: MatchedChunk[];
}

// ─── Crawl ────────────────────────────────────────────────────────────────────

/**
 * The request body for POST /api/crawl
 */
export interface CrawlRequest {
  agent_id: string;
  doc_url: string;
}

/**
 * Status updates sent during crawl progress polling.
 * The Create page polls GET /api/agents/:id to watch status + page_count change.
 */
export interface CrawlProgress {
  status: AgentStatus;
  page_count: number;
  message?: string;
}

// ─── Saved Agents ─────────────────────────────────────────────────────────────

export interface SavedAgent {
  user_id: string;
  agent_id: string;
  saved_at: string;
  // Joined from agents table when fetching dashboard data
  agent?: Agent;
}
