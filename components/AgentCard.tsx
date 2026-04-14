/**
 * components/AgentCard.tsx — Agent card for the Browse page grid
 *
 * This is a Server Component by default (no "use client").
 * It's purely presentational — it receives an Agent and renders it.
 * Navigation happens via a Link, no click handlers needed.
 *
 * Design notes from DESIGN.md:
 *   - "Grid Cards: Icons housed in secondary_container square with md roundedness"
 *   - "Forbid dividers. Use 32px vertical whitespace to separate header from body."
 *   - On hover: gradient overlay fades in + button changes to primary fill
 */

import Link from "next/link";
import type { Agent } from "@/lib/types";
import StatusBadge from "./ui/StatusBadge";

interface AgentCardProps {
  agent: Agent;
}

export default function AgentCard({ agent }: AgentCardProps) {
  // Format chat_count as "1.2k" for display
  function formatCount(n: number): string {
    if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
    return String(n);
  }

  // Relative time: "2h ago", "Just now", etc.
  function timeAgo(dateStr: string): string {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }

  return (
    /*
     * `group` enables group-hover: utilities on child elements.
     * The gradient overlay uses opacity-0 → opacity-100 on group-hover.
     * The "Chat Now" button changes from surface to primary on group-hover.
     */
    <div className="group relative bg-surface-container rounded-xl p-8 border border-outline-variant/5 hover:border-primary/20 transition-all duration-500">
      {/* Hover gradient overlay — gives the card a subtle glow on hover */}
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity rounded-xl pointer-events-none" />

      <div className="relative z-10">
        {/* Card header: icon + status badge */}
        <div className="flex justify-between items-start mb-8">
          {/* Agent icon container */}
          <div className="w-12 h-12 bg-secondary-container/40 rounded-lg flex items-center justify-center">
            {agent.logo_url ? (
              // If the agent has a logo URL, show it
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={agent.logo_url}
                alt={`${agent.name} logo`}
                className="w-7 h-7 object-contain"
              />
            ) : (
              // Default icon from Material Symbols
              <span className="material-symbols-outlined text-primary text-2xl">
                smart_toy
              </span>
            )}
          </div>

          {/* Status badge (Ready / Indexing / Outdated) */}
          <StatusBadge status={agent.status} />
        </div>

        {/* Agent name and description */}
        <h3 className="text-xl font-headline font-medium text-on-surface mb-3">
          {agent.name}
        </h3>
        <p className="text-on-surface-variant text-sm leading-relaxed mb-8 h-10 overflow-hidden line-clamp-2">
          {agent.description || "AI assistant trained on official documentation."}
        </p>

        {/* Stats row */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex flex-col">
            <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant/60 mb-1">
              Chats
            </span>
            <span className="font-headline text-sm font-medium">
              {formatCount(agent.chat_count)}
            </span>
          </div>
          <div className="flex flex-col items-end">
            <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant/60 mb-1">
              Updated
            </span>
            <span className="font-headline text-sm font-medium">
              {timeAgo(agent.updated_at)}
            </span>
          </div>
        </div>

        {/*
         * CTA Button — only show for ready agents.
         * group-hover:bg-primary and group-hover:text-on-primary creates the
         * "button fills with primary color on card hover" effect from the design.
         */}
        {agent.status === "ready" ? (
          <Link href={`/agent/${agent.id}`}>
            <button className="w-full py-3 bg-surface-container-high border border-outline-variant/20 rounded-lg font-headline text-sm font-medium group-hover:bg-primary group-hover:text-on-primary group-hover:border-transparent transition-all flex items-center justify-center gap-2">
              <span>Chat Now</span>
              <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </Link>
        ) : (
          // Disabled state for indexing/outdated agents
          <button
            disabled
            className="w-full py-3 bg-surface-container-high/50 border border-outline-variant/10 rounded-lg font-headline text-sm font-medium text-on-surface-variant/40 flex items-center justify-center gap-2 cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-sm status-pulse">
              {agent.status === "indexing" ? "hourglass_empty" : "warning"}
            </span>
            <span>{agent.status === "indexing" ? "Indexing..." : "Outdated"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
