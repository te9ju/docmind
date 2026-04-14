"use client";
/**
 * components/CrawlProgressPanel.tsx — Real-time crawl progress sidebar
 *
 * This component appears on the Create page after the user submits the form.
 * It polls the API every 3 seconds to show crawl progress until the agent
 * status changes from 'indexing' to 'ready'.
 */

import { useEffect, useState, useRef } from "react";
import type { Agent, AgentStatus } from "@/lib/types";

interface CrawlProgressPanelProps {
  agentId: string;
  onComplete: (agent: Agent) => void;
}

// Log entries shown in the terminal-style panel
interface LogEntry {
  time: string;
  type: "FETCH" | "SCRAPE" | "INDEX" | "EMBED" | "WARN" | "DONE" | "ERROR";
  message: string;
}

export default function CrawlProgressPanel({
  agentId,
  onComplete,
}: CrawlProgressPanelProps) {
  const [pageCount, setPageCount] = useState(0);
  const [status, setStatus] = useState<AgentStatus>("indexing");
  const [progress, setProgress] = useState(0); // 0-100
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      time: now(),
      type: "FETCH",
      message: "Crawler initialized. Starting discovery...",
    },
  ]);

  const logsEndRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Stable ref so the polling closure never captures a stale onComplete
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Auto-scroll the log terminal to the bottom
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  // Poll the agent status using a recursive setTimeout instead of setInterval.
  //
  // WHY NOT setInterval?
  //   setInterval fires every N ms regardless of whether the previous async
  //   callback has finished. If a fetch takes >3s, two callbacks run in
  //   parallel and their setState calls interleave unpredictably.
  //   A recursive setTimeout only schedules the next tick AFTER the current
  //   fetch resolves — no overlap possible.
  //
  useEffect(() => {
    let stopped = false;

    async function poll() {
      try {
        // cache: "no-cache" sends Cache-Control: no-cache in the request header,
        // which forces a real network round-trip and bypasses Chrome's memory
        // cache. cache: "no-store" only bypasses the HTTP disk cache — Chrome's
        // in-process memory cache still intercepts requests made to the same URL,
        // which is exactly why DevTools "Disable cache" (which kills all caches)
        // appeared to fix the problem while our fetch option didn't.
        const res = await fetch(`/api/agents/${agentId}`, { cache: "no-cache" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const agent: Agent = await res.json();

        setPageCount(agent.page_count);
        setStatus(agent.status);

        if (agent.status === "ready") {
          setProgress(100);
          addLog("DONE", `Agent ready! ${agent.page_count} pages indexed.`);
          onCompleteRef.current(agent);
          return; // stop polling
        } else if (agent.status === "indexing") {
          setProgress((prev) => Math.min(prev + Math.random() * 8, 95));
          addLog("INDEX", `${agent.page_count} pages indexed so far...`);
        }
      } catch {
        addLog("ERROR", "Failed to poll agent status.");
      }

      // Schedule next poll only if still mounted and not done
      if (!stopped) {
        timeoutRef.current = setTimeout(poll, 3000);
      }
    }

    // Kick off the first poll after an initial delay
    timeoutRef.current = setTimeout(poll, 3000);

    return () => {
      stopped = true;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [agentId]);

  function addLog(type: LogEntry["type"], message: string) {
    setLogs((prev) => [...prev.slice(-50), { time: now(), type, message }]);
  }

  // Log type → color mapping (matches the terminal design in DESIGN.md)
  const logColors: Record<LogEntry["type"], string> = {
    FETCH:  "text-primary-container",
    SCRAPE: "text-primary-container",
    INDEX:  "text-primary-container",
    EMBED:  "text-secondary",
    WARN:   "text-tertiary",
    DONE:   "text-primary",
    ERROR:  "text-error",
  };

  return (
    <div className="flex flex-col gap-6 h-full">
      {/* Progress card */}
      <div className="bg-surface-container-low p-6 rounded-xl border border-outline-variant/15">
        <div className="flex justify-between items-center mb-6">
          <h3 className="font-label text-xs uppercase tracking-widest text-primary">
            Crawling Status
          </h3>
          <span className="text-xs text-on-surface-variant font-label">
            {pageCount} pages indexed
          </span>
        </div>

        {/* Progress bar */}
        <div className="w-full bg-surface-container-highest h-1 rounded-full overflow-hidden mb-4">
          <div
            className="h-full gradient-primary shadow-[0_0_8px_#8083ff] transition-all duration-1000 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className="font-label text-[10px] text-on-surface-variant/60">
          {status === "ready" ? "Complete" : `${Math.round(progress)}% estimated`}
        </span>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4 mt-8">
          <div className="bg-surface-container p-4 rounded-lg">
            <span className="block text-[10px] font-label uppercase text-outline-variant mb-1">
              Pages Found
            </span>
            <span className="text-xl font-headline font-medium text-on-surface">
              {pageCount}
            </span>
          </div>
          <div className="bg-surface-container p-4 rounded-lg">
            <span className="block text-[10px] font-label uppercase text-outline-variant mb-1">
              Status
            </span>
            <span
              className={`text-xl font-headline font-medium ${
                status === "ready"
                  ? "text-primary"
                  : status === "indexing"
                  ? "text-tertiary"
                  : "text-error"
              }`}
            >
              {status === "ready" ? "Ready" : status === "indexing" ? "Running" : "Error"}
            </span>
          </div>
        </div>
      </div>

      {/* Terminal log panel */}
      <div className="bg-surface-container-lowest rounded-xl flex-grow overflow-hidden flex flex-col">
        {/* Mac-style window chrome */}
        <div className="bg-surface-container-high px-4 py-2 flex items-center gap-2 border-b border-outline-variant/10">
          <div className="flex gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-error/40" />
            <div className="w-2.5 h-2.5 rounded-full bg-tertiary/40" />
            <div className="w-2.5 h-2.5 rounded-full bg-primary/40" />
          </div>
          <span className="text-[10px] font-label uppercase tracking-widest text-on-surface-variant ml-2">
            crawler.log
          </span>
        </div>

        {/* Log entries */}
        <div className="p-4 font-label text-[11px] leading-relaxed text-on-surface-variant overflow-y-auto space-y-1 flex-grow no-scrollbar">
          {logs.map((log, i) => (
            <div
              key={i}
              className={`flex gap-4 ${
                i === logs.length - 1
                  ? "border-l-2 border-secondary-container pl-2 bg-secondary-container/5 py-1"
                  : ""
              }`}
            >
              <span className="text-outline-variant/50 shrink-0">{log.time}</span>
              <span className={`${logColors[log.type]} shrink-0`}>[{log.type}]</span>
              <span className={i === logs.length - 1 ? "text-secondary italic" : ""}>
                {log.message}
              </span>
            </div>
          ))}
          <div ref={logsEndRef} />
        </div>
      </div>
    </div>
  );
}

function now(): string {
  return new Date().toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
