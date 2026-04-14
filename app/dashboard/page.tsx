"use client";
/**
 * app/dashboard/page.tsx — User Dashboard
 *
 * Shows two sections (matching stitch_ai_doc_agents/user_dashboard/code.html):
 *   1. "My Active Agents" — agents the user created, with status/stats
 *   2. "Community Bookmarks" — agents the user saved from the Browse page
 *
 * Auth-protected: redirects to /login if not authenticated.
 */

import { useState, useEffect } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import StatusBadge from "@/components/ui/StatusBadge";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import type { Agent, SavedAgent } from "@/lib/types";
import type { User } from "@supabase/supabase-js";

export default function DashboardPage() {
  const supabase = createSupabaseBrowserClient();

  const [user, setUser] = useState<User | null>(null);
  const [myAgents, setMyAgents] = useState<Agent[]>([]);
  const [savedAgents, setSavedAgents] = useState<SavedAgent[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) {
        window.location.href = "/login?redirect=/dashboard";
        return;
      }
      setUser(data.user);
      await fetchData(data.user.id);
      setIsLoading(false);
    });
  }, []);

  async function fetchData(userId: string) {
    // Fetch agents this user created
    const { data: agentsData } = await supabase
      .from("agents")
      .select("*")
      .eq("created_by", userId)
      .order("created_at", { ascending: false });

    setMyAgents((agentsData as Agent[]) ?? []);

    // Fetch saved agents (bookmarks) with their agent details joined
    const { data: savedData } = await supabase
      .from("saved_agents")
      .select("*, agent:agents(*)")
      .eq("user_id", userId)
      .order("saved_at", { ascending: false });

    setSavedAgents((savedData as SavedAgent[]) ?? []);
  }

  async function handleUnsave(agentId: string) {
    if (!user) return;
    await supabase
      .from("saved_agents")
      .delete()
      .eq("user_id", user.id)
      .eq("agent_id", agentId);
    setSavedAgents((prev) => prev.filter((s) => s.agent_id !== agentId));
  }

  async function handleDeleteAgent(agentId: string) {
    if (!confirm("Delete this agent? This will remove all indexed documents.")) return;
    await supabase.from("agents").delete().eq("id", agentId);
    setMyAgents((prev) => prev.filter((a) => a.id !== agentId));
  }

  async function handleRecrawl(agentId: string, docUrl: string) {
    await supabase.from("agents").update({ status: "indexing", page_count: 0 }).eq("id", agentId);
    await fetch("/api/crawl", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agent_id: agentId, doc_url: docUrl }),
    });
    setMyAgents((prev) =>
      prev.map((a) => (a.id === agentId ? { ...a, status: "indexing", page_count: 0 } : a))
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full bg-primary animate-bounce"
              style={{ animationDelay: `${i * 0.15}s` }}
            />
          ))}
        </div>
      </div>
    );
  }

  const totalIndexedDocs = myAgents.reduce((sum, a) => sum + a.page_count, 0);

  return (
    <div className="min-h-screen flex bg-surface">
      {/* ── Side Nav ──────────────────────────────────────────────────── */}
      <aside className="hidden md:flex flex-col h-screen w-64 sticky left-0 bg-surface-container-low border-r border-outline-variant/10 py-6 px-4 gap-8">
        <div className="flex items-center gap-3 px-2">
          <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center">
            <span
              className="material-symbols-outlined text-on-primary-container"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              terminal
            </span>
          </div>
          <div>
            <h1 className="text-base font-bold text-on-surface font-headline">Tech Console</h1>
            <p className="font-label uppercase tracking-wider text-[10px] text-on-surface-variant">
              v2.4.0-stable
            </p>
          </div>
        </div>

        <nav className="flex flex-col gap-1">
          {[
            { label: "Analytics", icon: "analytics", href: "/dashboard" },
            { label: "Agents", icon: "smart_toy", href: "/browse", active: true },
            { label: "Settings", icon: "settings", href: "#" },
            { label: "Logs", icon: "terminal", href: "#" },
          ].map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-3 font-label uppercase tracking-wider text-xs transition-colors rounded-lg ${
                item.active
                  ? "text-primary bg-surface-container"
                  : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
              }`}
            >
              <span
                className="material-symbols-outlined"
                style={item.active ? { fontVariationSettings: "'FILL' 1" } : {}}
              >
                {item.icon}
              </span>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div>
          <Link href="/create">
            <button className="w-full py-3 gradient-primary text-on-primary-container rounded-xl font-headline font-medium transition-transform active:scale-95">
              New Agent
            </button>
          </Link>
        </div>

        <div className="mt-auto flex flex-col gap-1 border-t border-outline-variant/10 pt-6">
          <a className="flex items-center gap-3 text-on-surface-variant px-4 py-3 hover:bg-surface-container-high hover:text-on-surface transition-colors font-label uppercase tracking-wider text-xs rounded-lg">
            <span className="material-symbols-outlined">menu_book</span>
            <span>Documentation</span>
          </a>
        </div>
      </aside>

      {/* ── Main Content ───────────────────────────────────────────────── */}
      <main className="flex-1 flex flex-col overflow-x-hidden">
        {/* Top bar */}
        <header className="w-full top-0 sticky z-50 bg-surface flex justify-between items-center px-8 h-16 border-b border-outline-variant/10">
          <div className="flex items-center gap-8">
            <Link href="/" className="text-xl font-medium tracking-tight text-on-surface font-headline">
              DocMind
            </Link>
            <nav className="hidden lg:flex items-center gap-6">
              <Link href="/browse" className="text-on-surface-variant hover:text-on-surface transition-colors font-body font-medium text-sm">Browse</Link>
              <Link href="/create" className="text-on-surface-variant hover:text-on-surface transition-colors font-body font-medium text-sm">Create</Link>
              <Link href="/dashboard" className="text-primary border-b-2 border-primary pb-1 font-body font-medium text-sm">Dashboard</Link>
            </nav>
          </div>
        </header>

        <div className="p-8 max-w-7xl w-full mx-auto space-y-12">
          {/* Dashboard header with stats */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <p className="font-label text-primary tracking-widest text-xs uppercase mb-2">
                Architectural Overview
              </p>
              <h2 className="text-4xl font-headline font-medium tracking-tight text-on-surface">
                Agent Workspace
              </h2>
            </div>
            <div className="flex gap-4">
              <div className="px-6 py-3 rounded-xl bg-surface-container flex flex-col items-center">
                <span className="font-label text-[10px] text-on-surface-variant tracking-tighter">TOTAL AGENTS</span>
                <span className="text-2xl font-headline font-medium">{myAgents.length}</span>
              </div>
              <div className="px-6 py-3 rounded-xl bg-surface-container flex flex-col items-center">
                <span className="font-label text-[10px] text-on-surface-variant tracking-tighter">INDEXED DOCS</span>
                <span className="text-2xl font-headline font-medium">
                  {totalIndexedDocs >= 1000
                    ? `${(totalIndexedDocs / 1000).toFixed(1)}k`
                    : totalIndexedDocs}
                </span>
              </div>
            </div>
          </div>

          {/* ── My Active Agents ──────────────────────────────────────── */}
          <section className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="font-label text-sm tracking-widest uppercase text-on-surface-variant">
                My Active Agents
              </h3>
              <div className="h-px flex-1 mx-6 bg-outline-variant/15" />
            </div>

            {myAgents.length === 0 ? (
              // Empty state
              <Link href="/create">
                <div className="border-2 border-dashed border-outline-variant/10 rounded-xl p-12 flex flex-col items-center justify-center text-on-surface-variant hover:border-primary/20 hover:text-primary transition-all cursor-pointer group">
                  <span className="material-symbols-outlined text-4xl mb-2 group-hover:scale-110 transition-transform">add_circle</span>
                  <p className="font-label tracking-widest text-xs uppercase">Create Your First Agent</p>
                </div>
              </Link>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {myAgents.map((agent, i) => (
                  <div
                    key={agent.id}
                    className={`group relative overflow-hidden bg-surface-container rounded-xl p-8 transition-all hover:bg-surface-container-high border border-outline-variant/10 ${
                      i === 0 ? "md:col-span-2" : ""
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div className="space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="p-3 bg-secondary-container rounded-lg">
                            <span
                              className="material-symbols-outlined text-secondary"
                              style={{ fontVariationSettings: "'FILL' 1" }}
                            >
                              description
                            </span>
                          </div>
                          <div>
                            <h4 className="text-lg font-headline font-medium">{agent.name}</h4>
                            <p className="text-sm text-on-surface-variant">
                              Last updated {new Date(agent.updated_at).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <StatusBadge status={agent.status} />
                        </div>
                      </div>

                      {/* Action buttons (visible on hover) */}
                      <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        {agent.status !== "indexing" && agent.source_type === "url" && (
                          <button
                            onClick={() => handleRecrawl(agent.id, agent.doc_url!)}
                            className="p-2 hover:bg-surface-bright rounded-lg text-on-surface-variant hover:text-on-surface transition-colors"
                            title="Re-crawl"
                          >
                            <span className="material-symbols-outlined">model_training</span>
                          </button>
                        )}
                        <Link href={`/agent/${agent.id}`}>
                          <button className="p-2 hover:bg-surface-bright rounded-lg text-on-surface-variant hover:text-on-surface transition-colors" title="Chat">
                            <span className="material-symbols-outlined text-sm">chat</span>
                          </button>
                        </Link>
                        <button
                          onClick={() => handleDeleteAgent(agent.id)}
                          className="p-2 hover:bg-surface-bright rounded-lg text-error hover:bg-error/10 transition-colors"
                          title="Delete"
                        >
                          <span className="material-symbols-outlined text-sm">delete</span>
                        </button>
                      </div>
                    </div>

                    {/* Stats row */}
                    <div className="mt-8 pt-8 border-t border-outline-variant/10 grid grid-cols-3 gap-4">
                      <div>
                        <p className="font-label text-[10px] text-on-surface-variant tracking-widest">PAGES</p>
                        <p className="text-lg font-headline">{agent.page_count}</p>
                      </div>
                      <div>
                        <p className="font-label text-[10px] text-on-surface-variant tracking-widest">QUERIES</p>
                        <p className="text-lg font-headline">{agent.chat_count}</p>
                      </div>
                      <div>
                        <p className="font-label text-[10px] text-on-surface-variant tracking-widest">STATUS</p>
                        <p className="text-lg font-headline capitalize">{agent.status}</p>
                      </div>
                    </div>

                    {/* Progress bar for indexing agents */}
                    {agent.status === "indexing" && (
                      <div className="mt-4 space-y-2">
                        <div className="h-1 w-full bg-surface-container-highest rounded-full overflow-hidden">
                          <div className="h-full bg-tertiary w-[60%] shadow-[0_0_12px_rgba(255,183,131,0.4)] animate-pulse" />
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {/* Ghost "add new" card */}
                <Link href="/create">
                  <div className="md:col-span-2 border-2 border-dashed border-outline-variant/10 rounded-xl p-8 flex flex-col items-center justify-center text-on-surface-variant hover:border-primary/20 hover:text-primary transition-all cursor-pointer group min-h-[160px]">
                    <span className="material-symbols-outlined text-4xl mb-2 group-hover:scale-110 transition-transform">add_circle</span>
                    <p className="font-label tracking-widest text-xs uppercase">Initialize New Agent Node</p>
                  </div>
                </Link>
              </div>
            )}
          </section>

          {/* ── Community Bookmarks ───────────────────────────────────── */}
          <section className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="font-label text-sm tracking-widest uppercase text-on-surface-variant">
                Community Bookmarks
              </h3>
              <div className="h-px flex-1 mx-6 bg-outline-variant/15" />
            </div>

            {savedAgents.length === 0 ? (
              <div className="text-center py-12 text-on-surface-variant/40">
                <span className="material-symbols-outlined text-4xl mb-2 block">bookmark_border</span>
                <p className="font-label text-xs uppercase tracking-widest">No saved agents yet</p>
                <Link href="/browse" className="text-primary text-sm mt-4 inline-block hover:underline">
                  Browse the library
                </Link>
              </div>
            ) : (
              <div className="overflow-hidden bg-surface-container rounded-xl border border-outline-variant/10">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low/50">
                      {["Agent Identity", "Status", "Actions"].map((h) => (
                        <th key={h} className="px-6 py-4 font-label text-[10px] tracking-widest text-on-surface-variant uppercase">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/5">
                    {savedAgents.map((saved) => (
                      <tr key={saved.agent_id} className="hover:bg-surface-container-high/50 transition-colors group">
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-lg bg-surface-container-lowest flex items-center justify-center border border-outline-variant/10">
                              <span className="material-symbols-outlined text-primary text-xl">smart_toy</span>
                            </div>
                            <div>
                              <p className="font-headline font-medium text-sm">{saved.agent?.name ?? "Unknown"}</p>
                              <p className="text-xs text-on-surface-variant">
                                Saved {new Date(saved.saved_at).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          {saved.agent && <StatusBadge status={saved.agent.status} />}
                        </td>
                        <td className="px-6 py-5 text-right">
                          <button
                            onClick={() => handleUnsave(saved.agent_id)}
                            className="text-on-surface-variant hover:text-error transition-colors mr-4"
                            title="Remove bookmark"
                          >
                            <span className="material-symbols-outlined text-lg">bookmark_remove</span>
                          </button>
                          {saved.agent?.status === "ready" && (
                            <Link href={`/agent/${saved.agent_id}`}>
                              <button className="text-on-surface-variant hover:text-primary transition-colors">
                                <span className="material-symbols-outlined text-lg">launch</span>
                              </button>
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <Footer />
      </main>
    </div>
  );
}
