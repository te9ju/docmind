"use client";
/**
 * components/ChatInterface.tsx — The main chat UI
 *
 * This is the heart of the user experience. It manages:
 *   1. Local message state (the conversation history displayed in the UI)
 *   2. Sending messages to POST /api/chat
 *   3. Displaying AI responses with source citations
 *   4. Auto-scrolling to the latest message
 *
 * It's a Client Component because it uses React state, refs, and browser APIs.
 *
 * Architecture note: We keep conversation history in React state (not the DB).
 * This is a deliberate choice — chats are ephemeral sessions, not persistent.
 * If you wanted saved chat history, you'd add a `chats` table to the DB.
 */

import { useState, useRef, useEffect, useCallback } from "react";
import type { ChatMessage, Agent, MatchedChunk } from "@/lib/types";

// Generates a simple random ID for React keys (not cryptographically secure — that's fine here)
function genId() {
  return Math.random().toString(36).slice(2);
}

interface ChatInterfaceProps {
  agent: Agent;
}

export default function ChatInterface({ agent }: ChatInterfaceProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    // Seed the chat with a welcome message from the AI
    {
      id: genId(),
      role: "assistant",
      content: `Hello! I'm the **${agent.name}** documentation assistant. I've been trained on ${agent.doc_url ? `the official documentation at ${agent.doc_url}` : "your uploaded documentation files"}.\n\nAsk me anything — API endpoints, configuration options, code examples, troubleshooting — I'll answer based on the docs.`,
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // Ref to the bottom of the messages div — used to auto-scroll
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom whenever messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Build prior conversation turns to send as context with the next message.
  // We exclude the latest message (that's the current prompt).
  function buildHistory() {
    return messages
      .filter((m) => m.role !== "assistant" || m.sources !== undefined)
      .slice(0, -1)
      .map((m) => ({
        role: m.role === "user" ? ("user" as const) : ("assistant" as const),
        content: m.content,
      }));
  }

  const sendMessage = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;

    // Optimistically add the user message to the UI immediately
    const userMessage: ChatMessage = {
      id: genId(),
      role: "user",
      content: trimmed,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    // Add a "thinking" placeholder for the AI response
    const placeholderId = genId();
    setMessages((prev) => [
      ...prev,
      {
        id: placeholderId,
        role: "assistant",
        content: "",
        timestamp: new Date(),
      },
    ]);

    try {
      // POST to our RAG API route
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agent_id: agent.id,
          message: trimmed,
          history: buildHistory(),
        }),
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const data = await response.json();

      // Replace the placeholder with the real response
      setMessages((prev) =>
        prev.map((m) =>
          m.id === placeholderId
            ? {
                ...m,
                content: data.answer,
                sources: data.sources as MatchedChunk[],
              }
            : m
        )
      );
    } catch (err) {
      // Replace placeholder with error message
      setMessages((prev) =>
        prev.map((m) =>
          m.id === placeholderId
            ? {
                ...m,
                content:
                  "Sorry, I encountered an error processing your question. Please try again.",
              }
            : m
        )
      );
      console.error("[ChatInterface] Error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [input, isLoading, agent.id, messages]);

  // Allow Cmd+Enter or Ctrl+Enter to send
  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      sendMessage();
    }
  }

  return (
    <div className="flex-1 flex flex-col bg-surface relative">
      {/* Chat header bar */}
      <div className="h-14 flex items-center px-8 border-b border-outline-variant/10 bg-surface/70 backdrop-blur-xl z-40">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
          <span className="font-label uppercase tracking-widest text-xs text-on-surface-variant">
            Live Session · {agent.name}
          </span>
        </div>
      </div>

      {/* Messages scroll area */}
      <div className="flex-1 overflow-y-auto p-8 flex flex-col gap-8 no-scrollbar">
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}

        {/* Typing indicator when loading */}
        {isLoading && (
          <div className="flex items-center gap-3">
            <div className="w-6 h-6 rounded bg-secondary-container flex items-center justify-center">
              <span
                className="material-symbols-outlined text-secondary"
                style={{ fontSize: "14px" }}
              >
                smart_toy
              </span>
            </div>
            <div className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="w-2 h-2 rounded-full bg-on-surface-variant/40 animate-bounce"
                  style={{ animationDelay: `${i * 0.15}s` }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Invisible div at the bottom for auto-scroll target */}
        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="p-8 bg-surface border-t border-outline-variant/10">
        <div className="max-w-4xl mx-auto relative group">
          {/* Focus glow effect — gradient ring appears on focus-within */}
          <div className="absolute -inset-0.5 bg-gradient-to-r from-primary-container/20 to-secondary-container/20 rounded-2xl blur opacity-30 group-focus-within:opacity-100 transition duration-500" />

          <div className="relative bg-surface-container-low border border-outline-variant/20 rounded-2xl p-2 shadow-2xl flex flex-col">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Ask anything about ${agent.name} docs...`}
              rows={1}
              disabled={isLoading}
              className="w-full bg-transparent border-none focus:ring-0 p-4 text-on-surface placeholder:text-outline/40 resize-none min-h-[60px] outline-none"
            />

            <div className="flex items-center justify-between px-4 pb-3">
              <span className="font-label text-[9px] uppercase tracking-[0.2em] text-outline/60">
                ⌘ + Enter to send · Powered by {agent.name} official docs
              </span>

              <button
                onClick={sendMessage}
                disabled={isLoading || !input.trim()}
                className="bg-primary-container text-on-primary-container w-10 h-10 rounded-xl flex items-center justify-center shadow-lg active:scale-90 transition-transform disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90"
                aria-label="Send message"
              >
                <span className="material-symbols-outlined">send</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── MessageBubble sub-component ──────────────────────────────────────────────

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";

  if (isUser) {
    return (
      <div className="flex flex-col gap-3 max-w-2xl ml-auto">
        {/* User label */}
        <div className="flex items-center gap-3 mb-1 justify-end">
          <span suppressHydrationWarning className="font-label uppercase tracking-wider text-[10px] text-outline">
            You ·{" "}
            {message.timestamp.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
          <div className="w-6 h-6 rounded bg-primary-container flex items-center justify-center">
            <span
              className="material-symbols-outlined text-on-primary-container"
              style={{ fontSize: "14px" }}
            >
              person
            </span>
          </div>
        </div>
        {/* User bubble — gradient from design system */}
        <div className="bg-gradient-to-br from-primary-container to-primary text-on-primary-container rounded-xl rounded-tr-none p-5 shadow-lg">
          <p className="text-sm font-medium whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }

  // AI message
  return (
    <div className="flex flex-col gap-3 max-w-4xl">
      {/* AI label */}
      <div className="flex items-center gap-3 mb-1">
        <div className="w-6 h-6 rounded bg-secondary-container flex items-center justify-center">
          <span
            className="material-symbols-outlined text-secondary"
            style={{ fontSize: "14px" }}
          >
            smart_toy
          </span>
        </div>
        <span suppressHydrationWarning className="font-label uppercase tracking-wider text-[10px] text-outline">
          DocMind AI ·{" "}
          {message.timestamp.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </div>

      {/* AI bubble */}
      <div className="bg-surface-container-high border border-outline-variant/10 rounded-xl rounded-tl-none p-6 text-on-surface leading-relaxed shadow-sm">
        {message.content ? (
          <FormattedMessage content={message.content} />
        ) : (
          // Empty state — still loading
          <div className="h-4 w-32 bg-surface-container-highest rounded animate-pulse" />
        )}

        {/* Sources section — shown when we have retrieved chunks */}
        {message.sources && message.sources.length > 0 && (
          <details className="mt-6 border-t border-outline-variant/15 pt-4 group">
            <summary className="list-none flex items-center justify-between cursor-pointer font-label uppercase tracking-widest text-[10px] text-primary hover:text-on-surface transition-colors">
              <span>View Documentation Sources ({message.sources.length})</span>
              <span className="material-symbols-outlined text-sm group-open:rotate-180 transition-transform">
                expand_more
              </span>
            </summary>
            <div className="mt-4 flex flex-col gap-2">
              {message.sources.map((source, i) => (
                <a
                  key={source.id}
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 bg-surface-container-lowest rounded-lg border border-outline-variant/5 flex items-center justify-between hover:bg-surface-container-high transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-outline text-lg">
                      description
                    </span>
                    <span className="text-xs text-on-surface-variant">
                      {source.title || source.url}
                    </span>
                  </div>
                  <span className="text-[10px] font-label text-outline shrink-0 ml-4">
                    {(source.similarity * 100).toFixed(0)}% match
                  </span>
                </a>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}

// ─── Markdown-ish formatter ───────────────────────────────────────────────────
/*
 * We do minimal formatting here — just code block detection.
 * For a production app, you'd use react-markdown or similar.
 * This keeps our dependencies minimal while handling the most important case
 * (code blocks) that developers care about most.
 */
function FormattedMessage({ content }: { content: string }) {
  const parts = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-3">
      {parts.map((part, i) => {
        if (part.startsWith("```")) {
          // Extract language hint and code content
          const lines = part.slice(3, -3).split("\n");
          const lang = lines[0].trim();
          const code = lines.slice(1).join("\n");
          return (
            <div key={i} className="code-block">
              {lang && (
                <div className="text-[10px] font-label uppercase tracking-widest text-outline mb-2">
                  {lang}
                </div>
              )}
              <pre className="overflow-x-auto">
                <code>{code}</code>
              </pre>
            </div>
          );
        }
        // Regular text — render with basic bold/inline-code support
        return (
          <p key={i} className="whitespace-pre-wrap leading-relaxed">
            {part
              .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
              .map((segment, j) => {
                if (segment.startsWith("**") && segment.endsWith("**")) {
                  return <strong key={j}>{segment.slice(2, -2)}</strong>;
                }
                if (segment.startsWith("`") && segment.endsWith("`")) {
                  return (
                    <code
                      key={j}
                      className="bg-surface-container-lowest px-1.5 py-0.5 rounded text-secondary-fixed-dim text-sm font-label"
                    >
                      {segment.slice(1, -1)}
                    </code>
                  );
                }
                return segment;
              })}
          </p>
        );
      })}
    </div>
  );
}
