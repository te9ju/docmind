"use client";
// Skip static pre-rendering — all data is loaded client-side via fetch
export const dynamic = "force-dynamic";
/**
 * app/browse/page.tsx — Agent Library / Browse Page
 *
 * This is a Client Component because we need:
 *   1. Client-side search/filter state (the filter buttons and search input)
 *   2. Dynamic loading via fetch
 *
 * Alternatively you could make this a Server Component and use URL search params
 * for filtering, but client-side state is simpler for this UI pattern.
 *
 * Layout (matches stitch_ai_doc_agents/agent_library/code.html):
 *   - Top header: "Agent Library" title + "Create New Agent" CTA
 *   - Filter pill buttons (All / Popular / Recently Added / Recently Updated)
 *   - Bento-ish 3-column grid of AgentCards
 *   - "Load More" pagination
 */

import { useState, useEffect } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import AgentCard from "@/components/AgentCard";
import type { Agent } from "@/lib/types";

type SortOption = "chat_count" | "created_at" | "updated_at";

const FILTER_OPTIONS = [
  { label: "All", sort: "chat_count" as SortOption },
  { label: "Popular", sort: "chat_count" as SortOption },
  { label: "Recently Added", sort: "created_at" as SortOption },
  { label: "Recently Updated", sort: "updated_at" as SortOption },
];

const PAGE_SIZE = 9;

export default function BrowsePage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState(0);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  // Fetch agents whenever filter changes
  useEffect(() => {
    setPage(1);
    setAgents([]);
    fetchAgents(1, FILTER_OPTIONS[activeFilter].sort, true);
  }, [activeFilter]);

  async function fetchAgents(
    pageNum: number,
    sort: SortOption,
    reset = false
  ) {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        sort,
        page: String(pageNum),
        limit: String(PAGE_SIZE),
        ...(search ? { q: search } : {}),
      });
      const res = await fetch(`/api/agents?${params}`);
      const data: Agent[] = await res.json();

      setAgents((prev) => (reset ? data : [...prev, ...data]));
      setHasMore(data.length === PAGE_SIZE);
    } finally {
      setIsLoading(false);
    }
  }

  function handleLoadMore() {
    const nextPage = page + 1;
    setPage(nextPage);
    fetchAgents(nextPage, FILTER_OPTIONS[activeFilter].sort);
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setAgents([]);
    fetchAgents(1, FILTER_OPTIONS[activeFilter].sort, true);
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <Navbar />

      <main className="flex-1 px-8 py-10 max-w-7xl mx-auto w-full">
        {/* ── Page Header ───────────────────────────────────────────────── */}
        <div className="flex flex-col md:flex-row justify-between items-end gap-6 mb-12">
          <div>
            {/* Section label with accent line — from agent_library design */}
            <div className="flex items-center gap-2 mb-2">
              <span className="h-[2px] w-8 bg-primary-container" />
              <span className="font-label text-xs uppercase tracking-[0.2em] text-primary">
                Discovery Engine
              </span>
            </div>
            <h2 className="text-4xl font-headline font-medium tracking-tight text-on-surface">
              Agent Library
            </h2>
          </div>

          <Link href="/create">
            <button className="gradient-primary text-on-primary-container font-headline font-semibold px-6 py-3 rounded-xl flex items-center gap-2 hover:opacity-90 transition-all active:scale-95">
              <span className="material-symbols-outlined">add_circle</span>
              Create New Agent
            </button>
          </Link>
        </div>

        {/* ── Search + Filters ──────────────────────────────────────────── */}
        <div className="flex flex-col gap-4 mb-10">
          {/* Search bar */}
          <form onSubmit={handleSearch} className="max-w-lg">
            <div className="relative">
              <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant text-sm">
                search
              </span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search agents..."
                className="w-full bg-surface-container-low border-none rounded-xl pl-11 pr-4 py-3 text-sm font-label focus:ring-1 focus:ring-primary-container placeholder:text-on-surface-variant/50 outline-none"
              />
            </div>
          </form>

          {/* Filter pills */}
          <div className="flex flex-wrap items-center gap-3">
            {FILTER_OPTIONS.map((opt, i) => (
              <button
                key={opt.label}
                onClick={() => setActiveFilter(i)}
                className={`px-6 py-2 rounded-full font-label text-xs tracking-wider uppercase transition-all ${
                  activeFilter === i
                    ? "bg-primary-container text-on-primary-container"
                    : "bg-surface-container border border-outline-variant/15 text-on-surface-variant hover:bg-surface-container-high"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── Agent Grid ────────────────────────────────────────────────── */}
        {isLoading && agents.length === 0 ? (
          // Skeleton loading state
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="bg-surface-container rounded-xl p-8 border border-outline-variant/5 animate-pulse"
              >
                <div className="w-12 h-12 bg-surface-container-high rounded-lg mb-8" />
                <div className="h-6 bg-surface-container-high rounded mb-3 w-3/4" />
                <div className="h-4 bg-surface-container-high rounded mb-2 w-full" />
                <div className="h-4 bg-surface-container-high rounded w-2/3" />
              </div>
            ))}
          </div>
        ) : agents.length === 0 ? (
          // Empty state
          <div className="text-center py-32">
            <span className="material-symbols-outlined text-outline text-6xl mb-4 block">
              search_off
            </span>
            <p className="font-headline font-medium text-on-surface-variant text-lg mb-2">
              No agents found
            </p>
            <p className="text-on-surface-variant/60 text-sm mb-8">
              Be the first to create one!
            </p>
            <Link href="/create">
              <button className="gradient-primary text-on-primary-container px-6 py-3 rounded-xl font-label text-sm font-bold uppercase tracking-widest">
                Create Agent
              </button>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {agents.map((agent) => (
              <AgentCard key={agent.id} agent={agent} />
            ))}
          </div>
        )}

        {/* ── Load More ─────────────────────────────────────────────────── */}
        {hasMore && agents.length > 0 && (
          <div className="mt-16 flex flex-col items-center gap-4">
            <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant/40">
              Showing {agents.length} agents
            </p>
            <button
              onClick={handleLoadMore}
              disabled={isLoading}
              className="px-8 py-3 rounded-xl border border-outline-variant/20 hover:border-primary/40 hover:bg-surface-container transition-all flex items-center gap-3 disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-primary">refresh</span>
              <span className="font-headline text-sm font-medium">
                {isLoading ? "Loading..." : "Load More Records"}
              </span>
            </button>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
