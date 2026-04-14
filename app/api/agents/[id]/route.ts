/**
 * app/api/agents/[id]/route.ts — GET single agent
 *
 * GET /api/agents/:id
 *   → Returns full agent details
 *   → Used by the Create page to poll crawl progress
 *   → Used by the Chat page to load agent metadata
 */

import { NextRequest, NextResponse } from "next/server";
import { unstable_noStore as noStore } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  // Explicitly opt out of Next.js's data cache for the internal Supabase
  // fetch calls. force-dynamic prevents static generation of this route,
  // but noStore() is the explicit API for disabling the fetch data cache
  // within the handler — belt-and-suspenders for a route that must always
  // return live data.
  noStore();

  const { data, error } = await supabaseAdmin
    .from("agents")
    .select("*")
    .eq("id", params.id)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 });
  }

  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}
