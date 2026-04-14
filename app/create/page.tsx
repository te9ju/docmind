"use client";
export const dynamic = "force-dynamic";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CrawlProgressPanel from "@/components/CrawlProgressPanel";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import type { Agent, CreateAgentPayload } from "@/lib/types";

type Step = "identity" | "processing" | "done";
type SourceType = "url" | "file";

const ACCEPTED_TYPES = ".pdf,.md,.mdx,.txt";
const MAX_FILE_SIZE_MB = 50;

export default function CreatePage() {
  const router = useRouter();

  const [step, setStep] = useState<Step>("identity");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdAgent, setCreatedAgent] = useState<Agent | null>(null);

  // Source type toggle
  const [sourceType, setSourceType] = useState<SourceType>("url");

  // URL form fields
  const [name, setName] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [description, setDescription] = useState("");

  // File upload fields
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    createSupabaseBrowserClient().auth.getUser().then(({ data }) => {
      if (!data.user) router.push("/login?redirect=/create");
    });
  }, []);

  // ── File handling ────────────────────────────────────────────────────────────

  function validateAndAddFiles(incoming: FileList | null) {
    if (!incoming) return;
    const valid: File[] = [];
    const errors: string[] = [];

    Array.from(incoming).forEach((f) => {
      if (f.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
        errors.push(`${f.name} exceeds ${MAX_FILE_SIZE_MB} MB`);
      } else {
        valid.push(f);
      }
    });

    if (errors.length) setError(errors.join(", "));
    setFiles((prev) => {
      // Deduplicate by name
      const existing = new Set(prev.map((f) => f.name));
      return [...prev, ...valid.filter((f) => !existing.has(f.name))];
    });
  }

  function removeFile(name: string) {
    setFiles((prev) => prev.filter((f) => f.name !== name));
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    validateAndAddFiles(e.dataTransfer.files);
  }

  // ── Submit ───────────────────────────────────────────────────────────────────

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Service name is required.");
      return;
    }

    if (sourceType === "url") {
      if (!docUrl.trim()) { setError("Documentation URL is required."); return; }
      try { new URL(docUrl); } catch {
        setError("Please enter a valid URL (must start with https://).");
        return;
      }
    } else {
      if (files.length === 0) { setError("Please select at least one file."); return; }
    }

    setIsSubmitting(true);

    try {
      // Step 1: Create the agent record
      const payload: CreateAgentPayload = {
        name: name.trim(),
        doc_url: sourceType === "url" ? docUrl.trim() : undefined,
        description: description.trim() || undefined,
        logo_url: logoUrl.trim() || undefined,
        source_type: sourceType,
      };

      const createRes = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!createRes.ok) {
        const err = await createRes.json();
        throw new Error(err.error || "Failed to create agent");
      }

      const agent: Agent = await createRes.json();
      setCreatedAgent(agent);

      // Step 2a: URL — trigger crawler
      if (sourceType === "url") {
        await fetch("/api/crawl", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agent_id: agent.id, doc_url: agent.doc_url! }),
        });
      } else {
        // Step 2b: Files — send as multipart
        const form = new FormData();
        form.append("agent_id", agent.id);
        files.forEach((f) => form.append("files", f));
        await fetch("/api/ingest", { method: "POST", body: form });
      }

      setStep("processing");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleProcessingComplete(agent: Agent) {
    setCreatedAgent(agent);
    setStep("done");
  }

  const stepLabels = ["Identity", "Processing", "Deploy"];
  const stepIndex = step === "identity" ? 0 : step === "processing" ? 1 : 2;

  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <Navbar />

      <main className="flex-grow flex flex-col items-center py-12 px-6 max-w-7xl mx-auto w-full">
        {/* ── Step indicator ──────────────────────────────────────────────── */}
        <div className="w-full max-w-3xl mb-12">
          <div className="flex items-center justify-between relative">
            <div className="absolute top-2 left-0 w-full h-[2px] bg-outline-variant/20 z-0" />
            {stepLabels.map((label, i) => (
              <div key={label} className="relative z-10 flex flex-col items-center gap-2">
                <div className={`w-4 h-4 rounded-full transition-all ${
                  i <= stepIndex
                    ? "gradient-primary shadow-[0_0_10px_#8083ff]"
                    : "bg-surface-container-highest border border-outline-variant/30"
                }`} />
                <span className={`font-label text-[10px] uppercase tracking-widest ${
                  i === stepIndex ? "text-primary" : "text-on-surface-variant"
                }`}>{label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Steps 1 + 2: Form + progress panel side-by-side ────────────── */}
        {(step === "identity" || step === "processing") && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 w-full">
            {/* Form */}
            <section className="lg:col-span-7 flex flex-col gap-8">
              <div className="bg-surface-container p-10 rounded-xl shadow-2xl">
                <div className="mb-8">
                  <h1 className="text-3xl font-headline font-medium text-on-surface tracking-tight mb-2">
                    Create New Agent
                  </h1>
                  <p className="text-on-surface-variant text-sm">
                    Initialize your custom AI documentation assistant.
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* Name + Logo */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="flex flex-col gap-2">
                      <label className="font-label text-xs uppercase tracking-wider text-on-surface-variant">
                        Service Name *
                      </label>
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Stripe API"
                        disabled={step !== "identity"}
                        required
                        className="bg-surface-container-low border-none rounded-xl p-4 text-on-surface placeholder:text-outline-variant font-body focus:ring-2 focus:ring-primary-container outline-none disabled:opacity-50"
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="font-label text-xs uppercase tracking-wider text-on-surface-variant">
                        Logo URL
                      </label>
                      <input
                        value={logoUrl}
                        onChange={(e) => setLogoUrl(e.target.value)}
                        placeholder="https://assets.io/logo.png"
                        disabled={step !== "identity"}
                        className="bg-surface-container-low border-none rounded-xl p-4 text-on-surface placeholder:text-outline-variant font-body focus:ring-2 focus:ring-primary-container outline-none disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {/* Description */}
                  <div className="flex flex-col gap-2">
                    <label className="font-label text-xs uppercase tracking-wider text-on-surface-variant">
                      Agent Description
                    </label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="How should the agent describe this service to users?"
                      rows={3}
                      disabled={step !== "identity"}
                      className="bg-surface-container-low border-none rounded-xl p-4 text-on-surface placeholder:text-outline-variant font-body focus:ring-2 focus:ring-primary-container resize-none outline-none disabled:opacity-50"
                    />
                  </div>

                  {/* Source type toggle */}
                  <div className="flex flex-col gap-3">
                    <label className="font-label text-xs uppercase tracking-wider text-on-surface-variant">
                      Knowledge Source *
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      {(["url", "file"] as SourceType[]).map((type) => (
                        <button
                          key={type}
                          type="button"
                          disabled={step !== "identity"}
                          onClick={() => { setSourceType(type); setError(null); }}
                          className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-all font-label text-xs uppercase tracking-widest disabled:opacity-50 ${
                            sourceType === type
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-outline-variant/20 bg-surface-container-low text-on-surface-variant hover:border-primary/40"
                          }`}
                        >
                          <span className="material-symbols-outlined text-base">
                            {type === "url" ? "link" : "upload_file"}
                          </span>
                          {type === "url" ? "Documentation URL" : "Upload Files"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* URL input */}
                  {sourceType === "url" && (
                    <div className="flex flex-col gap-2">
                      <label className="font-label text-xs uppercase tracking-wider text-on-surface-variant">
                        Documentation Root URL *
                      </label>
                      <div className="relative">
                        <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-outline-variant">
                          link
                        </span>
                        <input
                          value={docUrl}
                          onChange={(e) => setDocUrl(e.target.value)}
                          placeholder="https://docs.stripe.com"
                          type="url"
                          disabled={step !== "identity"}
                          required
                          className="w-full bg-surface-container-low border-none rounded-xl p-4 pl-12 text-on-surface placeholder:text-outline-variant font-body focus:ring-2 focus:ring-primary-container outline-none disabled:opacity-50"
                        />
                      </div>
                    </div>
                  )}

                  {/* File upload */}
                  {sourceType === "file" && (
                    <div className="flex flex-col gap-3">
                      <label className="font-label text-xs uppercase tracking-wider text-on-surface-variant">
                        Documentation Files * <span className="normal-case tracking-normal text-outline-variant">(PDF, MD, MDX, TXT — max {MAX_FILE_SIZE_MB} MB each)</span>
                      </label>

                      {/* Drop zone */}
                      <div
                        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={onDrop}
                        onClick={() => step === "identity" && fileInputRef.current?.click()}
                        className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer transition-all ${
                          step !== "identity"
                            ? "opacity-50 cursor-not-allowed"
                            : isDragging
                            ? "border-primary bg-primary/5"
                            : "border-outline-variant/30 hover:border-primary/40 hover:bg-surface-container-low"
                        }`}
                      >
                        <span className="material-symbols-outlined text-3xl text-on-surface-variant">
                          cloud_upload
                        </span>
                        <p className="text-sm text-on-surface-variant font-body text-center">
                          Drag & drop files here, or <span className="text-primary">browse</span>
                        </p>
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept={ACCEPTED_TYPES}
                          disabled={step !== "identity"}
                          className="hidden"
                          onChange={(e) => validateAndAddFiles(e.target.files)}
                        />
                      </div>

                      {/* File list */}
                      {files.length > 0 && (
                        <ul className="space-y-2">
                          {files.map((f) => (
                            <li key={f.name} className="flex items-center justify-between bg-surface-container-low rounded-lg px-4 py-2.5">
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="material-symbols-outlined text-sm text-primary shrink-0">
                                  {f.name.endsWith(".pdf") ? "picture_as_pdf" : "description"}
                                </span>
                                <span className="text-sm font-body text-on-surface truncate">{f.name}</span>
                                <span className="text-xs text-outline-variant shrink-0">
                                  {(f.size / 1024 / 1024).toFixed(1)} MB
                                </span>
                              </div>
                              {step === "identity" && (
                                <button
                                  type="button"
                                  onClick={() => removeFile(f.name)}
                                  className="ml-3 text-outline-variant hover:text-error transition-colors shrink-0"
                                >
                                  <span className="material-symbols-outlined text-sm">close</span>
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {error && (
                    <div className="p-4 bg-error-container/20 border border-error/20 rounded-xl">
                      <p className="text-error text-sm font-label">{error}</p>
                    </div>
                  )}

                  <div className="pt-4 flex justify-end">
                    <button
                      type="submit"
                      disabled={isSubmitting || step !== "identity"}
                      className="gradient-primary text-on-primary-container px-8 py-3 rounded-xl font-headline font-semibold flex items-center gap-2 active:scale-95 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isSubmitting ? "Initializing..." : sourceType === "url" ? "Initialize Crawler" : "Start Ingestion"}
                      <span className="material-symbols-outlined">arrow_forward</span>
                    </button>
                  </div>
                </form>
              </div>
            </section>

            {/* Progress panel */}
            <section className="lg:col-span-5">
              {step === "processing" && createdAgent ? (
                <CrawlProgressPanel
                  agentId={createdAgent.id}
                  onComplete={handleProcessingComplete}
                />
              ) : (
                <div className="bg-surface-container-low p-6 rounded-xl border border-outline-variant/15 h-full flex flex-col items-center justify-center text-center gap-4 opacity-40">
                  <span className="material-symbols-outlined text-primary text-4xl">terminal</span>
                  <p className="font-label text-xs uppercase tracking-widest text-on-surface-variant">
                    {sourceType === "url" ? "Crawler" : "Ingestion"} log will appear here after submission
                  </p>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ── Step 3: Done ────────────────────────────────────────────────── */}
        {step === "done" && createdAgent && (
          <div className="w-full mt-4 glass-panel border border-outline-variant/20 rounded-2xl overflow-hidden shadow-2xl relative">
            <div className="absolute top-0 left-0 w-full h-1 gradient-primary" />
            <div className="p-12 flex flex-col lg:flex-row gap-12 items-center">
              <div className="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left">
                <div className="w-16 h-16 rounded-2xl bg-secondary-container/30 flex items-center justify-center mb-6">
                  <span className="material-symbols-outlined text-primary text-4xl" style={{ fontVariationSettings: "'FILL' 1" }}>
                    verified_user
                  </span>
                </div>
                <h2 className="text-4xl font-headline font-medium text-on-surface mb-4">
                  Agent Manifested
                </h2>
                <p className="text-on-surface-variant max-w-md mb-8">
                  Knowledge base synchronized. DocMind has processed{" "}
                  <strong className="text-on-surface">{createdAgent.page_count}</strong>{" "}
                  {sourceType === "file" ? "file" : "page"}{createdAgent.page_count !== 1 ? "s" : ""} and is now ready for deployment.
                </p>
                <div className="flex flex-wrap gap-4">
                  <Link href={`/agent/${createdAgent.id}`} prefetch={false}>
                    <button className="gradient-primary text-on-primary-container px-6 py-3 rounded-xl font-headline font-semibold flex items-center gap-2 active:scale-95 transition-transform">
                      <span className="material-symbols-outlined">chat</span>
                      Start Chatting
                    </button>
                  </Link>
                  <button
                    onClick={() => navigator.clipboard.writeText(`${window.location.origin}/agent/${createdAgent.id}`)}
                    className="bg-surface-container-high border border-outline-variant/20 text-on-surface px-6 py-3 rounded-xl font-headline font-medium flex items-center gap-2 hover:bg-surface-container-highest transition-colors"
                  >
                    <span className="material-symbols-outlined">share</span>
                    Share Agent
                  </button>
                </div>
              </div>

              {/* Chat preview mockup */}
              <div className="flex-1 w-full max-w-lg bg-surface-container-low rounded-xl overflow-hidden shadow-inner flex flex-col h-[280px]">
                <div className="p-4 border-b border-outline-variant/10 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg gradient-primary flex items-center justify-center text-on-primary-container font-label text-xs">DM</div>
                  <span className="font-label text-xs uppercase tracking-wider text-on-surface">{createdAgent.name} Assistant</span>
                </div>
                <div className="p-4 flex-grow flex flex-col justify-end gap-3">
                  <div className="flex justify-end">
                    <div className="bg-primary-container text-on-primary-container px-4 py-3 rounded-xl rounded-tr-none text-sm max-w-[80%]">
                      How do I get started with {createdAgent.name}?
                    </div>
                  </div>
                  <div className="flex justify-start">
                    <div className="bg-surface-container-high border border-outline-variant/15 px-4 py-3 rounded-xl rounded-tl-none text-sm max-w-[85%] text-on-surface-variant">
                      I&apos;m ready to help with <span className="text-primary">{createdAgent.name}</span> documentation. Ask me anything!
                    </div>
                  </div>
                </div>
                <div className="p-4 bg-surface-container border-t border-outline-variant/10">
                  <Link href={`/agent/${createdAgent.id}`} prefetch={false}>
                    <div className="bg-surface-container-low rounded-lg px-4 py-2 flex items-center gap-2 text-outline-variant font-label text-xs cursor-pointer hover:bg-surface-container-high transition-colors">
                      <span>Ask a question...</span>
                    </div>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
