/**
 * app/agent/[id]/page.tsx — Chat page for a specific agent
 *
 * This is a Server Component that fetches the agent data, then renders
 * the client-side ChatInterface component.
 *
 * Layout (matches stitch_ai_doc_agents/chat_interface/code.html):
 *   - Left sidebar: agent info, stats, nav links
 *   - Main chat area: messages + input
 *
 * The [id] in the file path is a dynamic segment — Next.js will pass
 * `params.id` to this component for any /agent/some-uuid URL.
 */

// Always render per-request — agent data changes as chat_count and status update.
export const dynamic = "force-dynamic";

import { notFound } from "next/navigation";
import Link from "next/link";
import ChatInterface from "@/components/ChatInterface";
import AgentIndexingScreen from "@/components/AgentIndexingScreen";
import { createSupabaseAdminClient } from "@/lib/supabase";
import type { Agent } from "@/lib/types";

// Fetch the agent from the DB
async function getAgent(id: string): Promise<Agent | null> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("agents")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !data) return null;
  return data as Agent;
}

// Increment chat_count when someone opens the chat page
// This is a fire-and-forget operation; errors are silently ignored
async function incrementChatCount(agentId: string) {
  const supabase = createSupabaseAdminClient();
  try {
    await supabase.rpc("increment_chat_count", { agent_id: agentId });
  } catch {
    // Silently ignore if the RPC doesn't exist yet
  }
}

export default async function AgentChatPage({
  params,
}: {
  params: { id: string };
}) {
  const agent = await getAgent(params.id);

  // If agent doesn't exist, show Next.js 404 page
  if (!agent) notFound();

  // If agent is still indexing, show a waiting screen that auto-refreshes.
  // AgentIndexingScreen is a Client Component — it polls the API and calls
  // router.refresh() when ready, which busts the Next.js router cache and
  // re-runs this Server Component with up-to-date status.
  if (agent.status === "indexing") {
    return <AgentIndexingScreen agentId={agent.id} agentName={agent.name} />;
  }

  return (
    /*
     * h-screen overflow-hidden: the chat page is a full-height layout.
     * We never want the page to scroll vertically — only the messages div scrolls.
     */
    <div className="h-screen flex flex-col bg-surface overflow-hidden">
      {/* Top nav bar */}
      <header className="w-full top-0 sticky bg-surface-container-low flex justify-between items-center px-8 h-16 border-b border-outline-variant/10 z-50">
        <div className="flex items-center gap-8">
          <Link href="/" className="text-xl font-medium tracking-tight text-on-surface font-headline hover:text-primary transition-colors">
            DocMind
          </Link>
          <nav className="hidden md:flex items-center gap-6 font-body font-medium text-sm">
            <Link href="/browse" className="text-on-surface-variant hover:text-on-surface transition-colors">Browse</Link>
            <Link href="/create" className="text-on-surface-variant hover:text-on-surface transition-colors">Create</Link>
            <Link href="/dashboard" className="text-on-surface-variant hover:text-on-surface transition-colors">Dashboard</Link>
          </nav>
        </div>
        <div className="flex items-center gap-4">
          <div className="bg-surface-container-low px-4 py-1.5 rounded-xl border border-outline-variant/15 flex items-center gap-2">
            <span className="material-symbols-outlined text-on-surface-variant text-sm">search</span>
            <span className="text-sm font-label uppercase tracking-wider text-on-surface-variant/50 w-40">
              Search across docs...
            </span>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* ── Left Sidebar — Agent Details ─────────────────────────────── */}
        <aside className="w-80 border-r border-outline-variant/15 bg-surface-container-low flex flex-col py-6 px-6 gap-8 overflow-y-auto no-scrollbar shrink-0">
          {/* Agent identity header */}
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-primary-container rounded-lg flex items-center justify-center">
              <span className="material-symbols-outlined text-on-primary-container">smart_toy</span>
            </div>
            <div>
              <h2 className="text-base font-bold text-on-surface font-headline">
                {agent.name}
              </h2>
              <p className="font-label uppercase tracking-wider text-[10px] text-on-surface-variant">
                Documentation Agent
              </p>
            </div>
          </div>

          {/* Agent details card */}
          <div className="flex flex-col gap-6">
            <div>
              <h3 className="font-label uppercase tracking-widest text-xs text-primary mb-3">
                Active Agent
              </h3>
              <div className="bg-surface-container p-4 rounded-xl border border-outline-variant/10">
                <h4 className="font-headline font-medium text-on-surface">
                  {agent.name}
                </h4>
                <p className="text-sm text-on-surface-variant mt-2 leading-relaxed">
                  {agent.description || "AI assistant trained on official documentation."}
                </p>
                <div className="mt-4 flex items-center gap-2 text-xs text-primary-container font-label uppercase tracking-tight">
                  <span className="material-symbols-outlined text-xs">
                    {agent.doc_url ? "link" : "upload_file"}
                  </span>
                  {agent.doc_url ? (
                    <a
                      href={agent.doc_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline truncate"
                    >
                      {agent.doc_url.replace(/^https?:\/\//, "")}
                    </a>
                  ) : (
                    <span className="text-on-surface-variant">Uploaded files</span>
                  )}
                </div>
              </div>
            </div>

            {/* Quick stats */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-surface-container-lowest p-3 rounded-lg">
                <p className="font-label uppercase text-[10px] text-outline">Pages</p>
                <p className="text-lg font-headline text-on-surface">{agent.page_count}</p>
              </div>
              <div className="bg-surface-container-lowest p-3 rounded-lg">
                <p className="font-label uppercase text-[10px] text-outline">Chats</p>
                <p className="text-lg font-headline text-on-surface">{agent.chat_count}</p>
              </div>
            </div>
          </div>

          {/* Navigation links */}
          <nav className="flex flex-col gap-2 font-label uppercase tracking-wider text-xs">
            <Link
              href="/browse"
              className="flex items-center gap-3 text-on-surface-variant px-4 py-3 hover:bg-surface-container hover:text-on-surface transition-all rounded-lg"
            >
              <span className="material-symbols-outlined">grid_view</span>
              <span>All Agents</span>
            </Link>
            <Link
              href="/create"
              className="flex items-center gap-3 text-on-surface-variant px-4 py-3 hover:bg-surface-container hover:text-on-surface transition-all rounded-lg"
            >
              <span className="material-symbols-outlined">add_circle</span>
              <span>Create Agent</span>
            </Link>
            <Link
              href="/dashboard"
              className="flex items-center gap-3 text-on-surface-variant px-4 py-3 hover:bg-surface-container hover:text-on-surface transition-all rounded-lg"
            >
              <span className="material-symbols-outlined">dashboard</span>
              <span>Dashboard</span>
            </Link>
          </nav>

          {/* Footer links */}
          {agent.doc_url && (
            <div className="mt-auto pt-6 border-t border-outline-variant/15 flex flex-col gap-2">
              <a
                href={agent.doc_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 text-on-surface-variant px-4 py-2 text-[10px] font-label uppercase tracking-widest hover:text-primary"
              >
                <span className="material-symbols-outlined text-sm">open_in_new</span>
                <span>Official Docs</span>
              </a>
            </div>
          )}
        </aside>

        {/* ── Main Chat Area — ChatInterface component ──────────────────── */}
        {/* ChatInterface is a Client Component that handles all the chat logic */}
        <ChatInterface agent={agent} />
      </div>
    </div>
  );
}
