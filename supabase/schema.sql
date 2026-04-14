-- =============================================================================
-- DocMind — Full Database Schema
-- Run this in the Supabase SQL Editor (Dashboard → SQL Editor → New Query)
-- =============================================================================

-- =============================================================================
-- STEP 1: Enable the pgvector extension
-- =============================================================================
--
-- pgvector is a PostgreSQL extension that adds a native `vector` data type and
-- several distance-operator functions (cosine, L2, inner product).
-- We use cosine similarity for RAG retrieval because:
--   • Cosine measures the ANGLE between two vectors, not their magnitude.
--   • This means a short chunk and a long chunk about the same concept
--     score well together — we care about semantic direction, not length.
-- Without this line, the `vector(768)` column type below would fail.
--
create extension if not exists vector;

-- =============================================================================
-- STEP 2: agents table
-- =============================================================================
--
-- Each row represents ONE documentation agent — e.g. "Stripe API Docs".
-- Agents are public and shared across all users.
--
create table if not exists agents (
  -- UUID primary key: universally unique, safe to expose in URLs, no sequential guessing
  id           uuid primary key default gen_random_uuid(),

  -- The display name shown in the UI, e.g. "Stripe", "Firebase Auth"
  name         text not null,

  -- A short human-readable description of what this agent covers.
  -- Shown on agent cards in the Browse page.
  description  text,

  -- The root URL that was crawled to build this agent's knowledge base.
  -- NULL for file-based agents (no URL to crawl).
  doc_url      text,

  -- How this agent's knowledge base was built.
  -- 'url'  → crawled from a documentation website
  -- 'file' → indexed from uploaded files (PDF, Markdown, etc.)
  source_type  text not null default 'url'
               check (source_type in ('url', 'file')),

  -- Optional URL to the service's logo image.
  -- Used in AgentCard for visual identity.
  logo_url     text,

  -- Agent lifecycle status. Three valid states:
  --   'indexing'  → crawler is currently running, agent is not yet usable
  --   'ready'     → crawl complete, embeddings stored, agent is live
  --   'outdated'  → docs have likely been updated, re-crawl recommended
  -- We use a check constraint to enforce these exact values at the DB level.
  status       text not null default 'indexing'
               check (status in ('indexing', 'ready', 'outdated')),

  -- How many documentation pages were successfully crawled.
  -- Displayed as metadata on the agent card.
  page_count   integer not null default 0,

  -- Total number of chat sessions across all users.
  -- Used for sorting by popularity in the Browse page.
  chat_count   integer not null default 0,

  -- Foreign key to Supabase's built-in auth.users table.
  -- auth.users is managed by Supabase Auth — we never write to it directly.
  -- ON DELETE SET NULL: if a user deletes their account, their agents remain
  -- public for the community (orphaned agents are fine, private ones would need different handling).
  created_by   uuid references auth.users(id) on delete set null,

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Index on status so the Browse page can quickly filter to only 'ready' agents
create index if not exists agents_status_idx on agents(status);

-- Index on created_by so the Dashboard can fast-fetch "my agents"
create index if not exists agents_created_by_idx on agents(created_by);

-- Index on chat_count for "sort by popularity" queries
create index if not exists agents_chat_count_idx on agents(chat_count desc);

-- =============================================================================
-- STEP 3: documents table (the vector store)
-- =============================================================================
--
-- This is the heart of the RAG system. Every document chunk from every agent
-- lives here, alongside its embedding vector.
--
-- Chunking strategy (implemented in crawler/embedder.ts):
--   • Target chunk size: ~500 tokens (~2000 characters)
--   • Overlap: ~50 tokens (~200 characters) between consecutive chunks
--
-- WHY 500 TOKENS?
--   LLMs have a context window limit. If chunks are too large, you can only
--   fit 1-2 of them in the prompt. If too small, each chunk lacks enough
--   context to be useful. 500 tokens is the sweet spot for technical docs:
--   it usually covers one complete concept (e.g., one function signature +
--   its explanation + an example).
--
-- WHY OVERLAP?
--   A concept in the documentation might span a chunk boundary. Without overlap,
--   searching for "how to use X" might return a chunk that starts mid-sentence.
--   Overlapping ensures the beginning and end context of adjacent chunks overlap,
--   so no important sentence gets cut off in retrieval.
--
create table if not exists documents (
  id           uuid primary key default gen_random_uuid(),

  -- Which agent this document chunk belongs to
  -- ON DELETE CASCADE: when an agent is deleted, all its document chunks are
  -- automatically deleted too. This keeps storage clean.
  agent_id     uuid not null references agents(id) on delete cascade,

  -- The URL of the page this chunk came from.
  -- Shown as a "source" link below AI responses.
  url          text not null,

  -- The HTML <title> of the page, or a heading extracted from the page content.
  title        text,

  -- The raw text content of this chunk (after HTML stripping and cleaning).
  -- We store the raw text so we can show it as source context to users.
  content      text not null,

  -- The sequential index of this chunk within its parent page.
  -- chunk_index=0 is the first chunk from that URL, chunk_index=1 is the second, etc.
  -- Useful for reconstructing the original document order if needed.
  chunk_index  integer not null default 0,

  -- THE KEY COLUMN: the embedding vector.
  -- vector(768) means each embedding is an array of 768 floats.
  -- Why 768? The nomic-embed-text model (via Ollama) outputs 768-dimensional vectors.
  -- You MUST match this number to your embedding model's output dimensions.
  -- If you switch embedding models, you'd need to re-embed all documents.
  embedding    vector(768),

  created_at   timestamptz not null default now()
);

-- Standard index for fetching all chunks of a given agent
create index if not exists documents_agent_id_idx on documents(agent_id);

-- =============================================================================
-- STEP 4: The pgvector index (HNSW)
-- =============================================================================
--
-- Without this index, every similarity search does a full table scan (O(n)).
-- For 10,000+ chunks, that's too slow.
--
-- HNSW (Hierarchical Navigable Small World) is an approximate nearest neighbor
-- algorithm. It builds a graph structure that allows sub-linear time search.
-- The trade-off: HNSW uses more memory and takes longer to build than IVFFlat,
-- but it's significantly faster at query time and handles insertions better.
--
-- `vector_cosine_ops` tells pgvector to optimize this index for cosine distance,
-- matching our match_documents RPC function below.
--
create index if not exists documents_embedding_idx
  on documents
  using hnsw (embedding vector_cosine_ops);

-- =============================================================================
-- STEP 5: saved_agents (bookmarks join table)
-- =============================================================================
--
-- Users can "save" (bookmark) any public agent to their dashboard.
-- This is a classic many-to-many join table: one user → many agents,
-- one agent → many users.
--
create table if not exists saved_agents (
  -- Composite primary key: a user can only save a given agent once.
  -- This enforces uniqueness at the database level, not just the app layer.
  user_id   uuid not null references auth.users(id) on delete cascade,
  agent_id  uuid not null references agents(id) on delete cascade,
  saved_at  timestamptz not null default now(),

  primary key (user_id, agent_id)
);

create index if not exists saved_agents_user_idx on saved_agents(user_id);

-- =============================================================================
-- STEP 6: match_documents RPC (the RAG retrieval function)
-- =============================================================================
--
-- This is the function our RAG pipeline calls to find relevant document chunks.
-- We implement it as a Postgres RPC (Remote Procedure Call) for two reasons:
--   1. Performance: the similarity computation runs inside the database,
--      avoiding the round-trip of fetching all vectors to the app server.
--   2. Security: we can add Row Level Security policies here later.
--
-- HOW IT WORKS:
--   1. The caller passes in a `query_embedding` (768 floats) — the embedding
--      of the user's question.
--   2. pgvector computes `1 - cosine_distance(embedding, query_embedding)` for
--      every row in `documents` that matches `filter_agent_id`.
--      - cosine_distance returns 0 (identical) to 2 (opposite).
--      - 1 - cosine_distance maps this to 1 (identical) to -1 (opposite).
--      - We call this "similarity" — higher = more relevant.
--   3. We return the top `match_count` rows where similarity >= `match_threshold`.
--
-- PARAMETERS:
--   query_embedding  — The embedded form of the user's question
--   filter_agent_id  — Restrict search to one agent's chunks (crucial! we don't
--                      want to mix Stripe docs with Firebase docs in one answer)
--   match_count      — How many chunks to return (we use 5 in rag.ts)
--   match_threshold  — Minimum similarity score (0.0–1.0). Default 0.7 filters
--                      out truly unrelated content that just happened to rank.
--
create or replace function match_documents(
  query_embedding  vector(768),
  filter_agent_id  uuid,
  match_count      int     default 5,
  match_threshold  float   default 0.7
)
returns table (
  id          uuid,
  agent_id    uuid,
  url         text,
  title       text,
  content     text,
  chunk_index int,
  similarity  float
)
language sql stable
as $$
  select
    d.id,
    d.agent_id,
    d.url,
    d.title,
    d.content,
    d.chunk_index,
    -- `<=>` is pgvector's cosine distance operator.
    -- 1 - distance = similarity (1.0 = identical, 0.0 = orthogonal)
    1 - (d.embedding <=> query_embedding) as similarity
  from documents d
  where
    d.agent_id = filter_agent_id
    -- Pre-filter before computing exact similarities:
    -- Only consider vectors within cosine distance (1 - threshold) of the query.
    -- This uses the HNSW index and dramatically speeds up the search.
    and d.embedding <=> query_embedding < 1 - match_threshold
  order by d.embedding <=> query_embedding
  limit match_count;
$$;

-- =============================================================================
-- STEP 7: Row Level Security (RLS)
-- =============================================================================
--
-- RLS means every query is automatically filtered based on who is asking.
-- Without RLS, any authenticated user could read/write any row.
--
-- IMPORTANT: After enabling RLS, you must explicitly grant access via policies.
-- Supabase uses the `anon` and `authenticated` roles for client requests.
-- The `service_role` key bypasses RLS entirely — only use it on the server side.
--

-- agents: publicly readable, only the creator can update/delete
alter table agents enable row level security;

create policy "Agents are publicly readable"
  on agents for select using (true);

create policy "Authenticated users can create agents"
  on agents for insert
  with check (auth.uid() = created_by);

create policy "Creators can update their agents"
  on agents for update
  using (auth.uid() = created_by);

create policy "Creators can delete their agents"
  on agents for delete
  using (auth.uid() = created_by);

-- documents: publicly readable (agents are public), service_role handles inserts
alter table documents enable row level security;

create policy "Documents are publicly readable"
  on documents for select using (true);

-- NOTE: The crawler uses the service_role key (SUPABASE_SERVICE_ROLE_KEY) to
-- insert documents, which bypasses RLS. We don't expose a public insert policy
-- because only the crawler should write to this table.

-- saved_agents: users can only see and manage their own bookmarks
alter table saved_agents enable row level security;

create policy "Users can read their own saved agents"
  on saved_agents for select
  using (auth.uid() = user_id);

create policy "Users can save agents"
  on saved_agents for insert
  with check (auth.uid() = user_id);

create policy "Users can remove their saved agents"
  on saved_agents for delete
  using (auth.uid() = user_id);

-- =============================================================================
-- STEP 8: Auto-update updated_at trigger
-- =============================================================================
--
-- Postgres doesn't update `updated_at` automatically on row changes.
-- This trigger function does it for us on any UPDATE to the agents table.
--
create or replace function update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger agents_updated_at
  before update on agents
  for each row execute function update_updated_at_column();

-- =============================================================================
-- DONE. Tables created: agents, documents, saved_agents
-- Functions created: match_documents, update_updated_at_column
-- Indexes created: on status, agent_id, chat_count, embedding (HNSW)
-- =============================================================================
