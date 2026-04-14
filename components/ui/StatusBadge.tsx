/**
 * components/ui/StatusBadge.tsx — Agent status pill badge
 *
 * Shows the current lifecycle status of an agent with a color-coded dot.
 * From DESIGN.md:
 *   - Ready → primary dot with glow
 *   - Indexing → tertiary dot with pulse animation
 *   - Outdated → error dot
 */

import type { AgentStatus } from "@/lib/types";

const statusConfig = {
  ready: {
    label: "Ready",
    dotClass: "bg-primary shadow-[0_0_8px_rgba(192,193,255,0.6)]",
    textClass: "text-on-surface-variant",
  },
  indexing: {
    label: "Indexing",
    dotClass: "bg-tertiary shadow-[0_0_8px_rgba(255,183,131,0.6)] status-pulse",
    textClass: "text-tertiary",
  },
  outdated: {
    label: "Outdated",
    dotClass: "bg-error",
    textClass: "text-error",
  },
};

export default function StatusBadge({ status }: { status: AgentStatus }) {
  const config = statusConfig[status];
  return (
    <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-lowest border border-outline-variant/10">
      <span className={`w-1.5 h-1.5 rounded-full ${config.dotClass}`} />
      <span className={`font-label text-[10px] uppercase tracking-widest ${config.textClass}`}>
        {config.label}
      </span>
    </div>
  );
}
