/**
 * app/api/agents/route.ts — GET all agents / POST create agent
 *
 * GET  /api/agents?sort=chat_count&page=1&limit=9&q=stripe
 *   → Returns paginated list of agents matching the query
 *
 * POST /api/agents
 *   → Creates a new agent record with status 'indexing'
 *   → Returns the created agent
 *   → Auth required (JWT from cookie)
 *
 * Why API routes instead of Server Actions?
 *   API routes give us explicit HTTP semantics (GET/POST, status codes)
 *   and are easier to call from the crawler script (which runs as Node.js,
 *   not inside Next.js). Server Actions are great for form mutations but
 *   less composable for external callers.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabaseAdmin } from "@/lib/supabase";
import { cookies } from "next/headers";
import type { CreateAgentPayload } from "@/lib/types";

// ─── GET /api/agents ──────────────────────────────────────────────────────────
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  const sort = searchParams.get("sort") || "chat_count";
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || "9");
  const q = searchParams.get("q") || "";

  // Validate sort parameter to prevent injection
  const allowedSorts = ["chat_count", "created_at", "updated_at"];
  const safeSort = allowedSorts.includes(sort) ? sort : "chat_count";

  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = supabaseAdmin
    .from("agents")
    .select("*")
    .eq("status", "ready") // Only show ready agents in the public browse page
    .order(safeSort, { ascending: false })
    .range(from, to);

  // Text search across name and description
  // `ilike` = case-insensitive LIKE; %q% matches anywhere in the string
  if (q) {
    query = query.or(`name.ilike.%${q}%,description.ilike.%${q}%`);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data ?? []);
}

// ─── POST /api/agents ─────────────────────────────────────────────────────────
export async function POST(request: NextRequest) {
  // Authenticate the request using the session cookie
  const cookieStore = cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) { return cookieStore.get(name)?.value; },
        set() {},
        remove() {},
      },
    }
  );

  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const body: CreateAgentPayload = await request.json();

  if (!body.name?.trim()) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  const isFileAgent = body.source_type === "file";

  // URL agents require a valid doc_url. File agents store null.
  let docUrl: string | null = null;
  if (!isFileAgent) {
    if (!body.doc_url?.trim()) {
      return NextResponse.json({ error: "doc_url is required" }, { status: 400 });
    }
    try {
      new URL(body.doc_url);
    } catch {
      return NextResponse.json({ error: "Invalid doc_url format" }, { status: 400 });
    }
    docUrl = body.doc_url.trim();
  }

  const { data, error } = await supabaseAdmin
    .from("agents")
    .insert({
      name: body.name.trim(),
      description: body.description?.trim() || null,
      doc_url: docUrl,
      logo_url: body.logo_url?.trim() || null,
      source_type: isFileAgent ? "file" : "url",
      status: "indexing",
      created_by: user.id,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data, { status: 201 });
}
