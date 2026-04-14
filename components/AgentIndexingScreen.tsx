"use client";
/**
 * components/AgentIndexingScreen.tsx — Indexing wait screen with auto-refresh
 *
 * Shown on /agent/[id] when the agent's status is still "indexing".
 *
 * WHY A CLIENT COMPONENT?
 *   The parent (agent/[id]/page.tsx) is a Server Component. When Next.js
 *   renders the "indexing" state server-side, it stores that RSC payload in
 *   the client-side Router Cache for ~30 seconds. If you navigate away and
 *   come back, Next.js serves the cached "indexing" page even if the agent
 *   is now ready — no server round-trip happens.
 *
 *   Calling router.refresh() from a Client Component invalidates the Router
 *   Cache entry and forces the server component to re-render with fresh data.
 *   This is the only reliable way to bust the client-side cache without a
 *   full browser reload.
 */

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Agent } from "@/lib/types";

interface Props {
  agentId: string;
  agentName: string;
}

export default function AgentIndexingScreen({ agentId, agentName }: Props) {
  const router = useRouter();
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    let stopped = false;

    async function poll() {
      try {
        const res = await fetch(`/api/agents/${agentId}`, { cache: "no-cache" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const agent: Agent = await res.json();
        if (agent.status === "ready") {
          router.refresh();
          return; // stop polling
        }
      } catch {
        // Silently ignore network errors — will retry on next tick
      }

      if (!stopped) {
        timeoutRef.current = setTimeout(poll, 3000);
      }
    }

    timeoutRef.current = setTimeout(poll, 3000);

    return () => {
      stopped = true;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [agentId, router]);

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center px-8">
      <div className="text-center max-w-md">
        <div className="w-16 h-16 rounded-2xl bg-secondary-container/30 flex items-center justify-center mx-auto mb-6">
          <span className="material-symbols-outlined text-tertiary text-3xl status-pulse">
            hourglass_empty
          </span>
        </div>
        <h2 className="text-2xl font-headline font-medium text-on-surface mb-3">
          {agentName} is being indexed
        </h2>
        <p className="text-on-surface-variant text-sm mb-8">
          The crawler is still processing documentation pages. This page will
          update automatically when it&apos;s ready.
        </p>
        <div className="flex gap-4 justify-center">
          <Link href="/browse">
            <button className="bg-surface-container border border-outline-variant/20 text-on-surface px-6 py-3 rounded-xl font-label text-sm uppercase tracking-widest">
              Browse Other Agents
            </button>
          </Link>
        </div>
      </div>
    </div>
  );
}
