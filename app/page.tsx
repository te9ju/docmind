/**
 * app/page.tsx — Landing Page
 *
 * Server Component — all data is fetched on the server, no client JS needed.
 * We fetch the 4 most popular agents to display in the "Popular Agents" row.
 *
 * Layout structure (matches stitch_ai_doc_agents/landing_page/code.html):
 *   1. Navbar
 *   2. Hero section — headline + search bar
 *   3. Popular agents row (4 cards)
 *   4. "How It Works" bento grid
 *   5. CTA banner
 *   6. Footer
 */

// Force dynamic rendering — this page fetches live agent data from the DB.
// Without this, Next.js tries to statically render it at build time, when
// env vars and the DB aren't available. "force-dynamic" = render per-request (SSR).
export const dynamic = "force-dynamic";

import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { createSupabaseAdminClient } from "@/lib/supabase";
import type { Agent } from "@/lib/types";

async function getPopularAgents(): Promise<Agent[]> {
  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("agents")
    .select("*")
    .eq("status", "ready")
    .order("chat_count", { ascending: false })
    .limit(4);
  return (data as Agent[]) ?? [];
}

export default async function LandingPage() {
  const popularAgents = await getPopularAgents();

  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <Navbar />

      <main className="relative flex-grow">
        {/* ── Hero Section ──────────────────────────────────────────────── */}
        <section className="relative pt-24 pb-32 px-8 overflow-hidden">
          {/* Background glow — blurred radial behind the hero text */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full opacity-20 pointer-events-none">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-primary-container blur-[120px] rounded-full" />
          </div>

          <div className="max-w-6xl mx-auto text-center relative z-10">
            {/* Community badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-high border border-outline-variant/15 mb-8">
              <span
                className="material-symbols-outlined text-primary text-sm"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                verified
              </span>
              <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                Community Powered Documentation
              </span>
            </div>

            {/* Main headline */}
            <h1 className="text-5xl md:text-7xl font-headline font-medium tracking-tight text-on-surface mb-6 leading-tight">
              AI chatbots for any{" "}
              <span className="text-primary">documentation</span>, built by the
              community.
            </h1>

            <p className="text-on-surface-variant text-lg max-w-2xl mx-auto mb-12">
              Access instantly engineered LLMs trained on Stripe, Firebase,
              Supabase, and thousands of other technical docs.
            </p>

            {/* Search bar — links to Browse page */}
            <Link href="/browse" className="block max-w-2xl mx-auto">
              <div className="glass-panel p-2 rounded-full border border-outline-variant/15 shadow-[0_20px_40px_rgba(0,0,0,0.4)]">
                <div className="flex items-center gap-4 px-4 h-14">
                  <span className="material-symbols-outlined text-outline">search</span>
                  <span className="font-label text-sm tracking-wide text-outline/50 flex-grow text-left">
                    Search for an agent… e.g. Stripe, Firebase, Supabase
                  </span>
                  <div className="gradient-primary text-on-primary-container px-6 h-10 rounded-full font-label text-xs font-bold uppercase tracking-widest flex items-center whitespace-nowrap">
                    Explore
                  </div>
                </div>
              </div>
            </Link>
          </div>
        </section>

        {/* ── Popular Agents Row ─────────────────────────────────────────── */}
        <section className="px-8 pb-32">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-center justify-between mb-8 border-b border-outline-variant/15 pb-4">
              <h2 className="font-label text-xs uppercase tracking-[0.2em] text-on-surface-variant">
                Popular Technical Agents
              </h2>
              <Link
                href="/browse"
                className="text-primary font-label text-[10px] uppercase tracking-widest hover:underline"
              >
                View All Registry
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              {(popularAgents.length > 0
                ? popularAgents
                : // Placeholder cards when no agents exist yet
                  [
                    { id: "#", name: "Stripe", description: "Financial API Specialist" },
                    { id: "#", name: "Twilio", description: "Comm Architecture" },
                    { id: "#", name: "AWS", description: "Cloud Infrastructure" },
                    { id: "#", name: "Firebase", description: "App Platform" },
                  ]
              ).map((agent) => (
                <Link key={agent.id} href={agent.id === "#" ? "/browse" : `/agent/${agent.id}`}>
                  <div className="bg-surface-container group p-6 rounded-xl border border-outline-variant/10 hover:border-primary/30 transition-all cursor-pointer">
                    <div className="w-12 h-12 bg-secondary-container/40 rounded-lg flex items-center justify-center mb-12 group-hover:scale-110 transition-transform">
                      <span className="material-symbols-outlined text-primary">smart_toy</span>
                    </div>
                    <h3 className="font-headline font-medium text-lg mb-1">{agent.name}</h3>
                    <p className="font-label text-[10px] text-on-surface-variant uppercase tracking-widest">
                      {(agent as Agent).description?.slice(0, 28) || "Documentation Agent"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ── How It Works ──────────────────────────────────────────────── */}
        <section className="px-8 pb-32 bg-surface-container-lowest py-24">
          <div className="max-w-6xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-stretch">
              <div className="md:col-span-4 flex flex-col justify-center">
                <h2 className="text-3xl font-headline font-medium text-on-surface mb-4">
                  Engineered for absolute technical authority.
                </h2>
                <p className="text-on-surface-variant text-sm mb-8 leading-relaxed">
                  We don&apos;t just index text. We ingest architectural patterns,
                  type systems, and deployment workflows to provide accurate answers.
                </p>
              </div>
              <div className="md:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-surface-container p-8 rounded-xl border border-outline-variant/15 flex flex-col gap-6">
                  <div className="flex justify-between items-start">
                    <span className="font-label text-3xl font-bold text-outline-variant/30">01</span>
                    <span className="material-symbols-outlined text-primary text-3xl">search</span>
                  </div>
                  <div>
                    <h4 className="font-headline font-medium text-lg mb-2">Search</h4>
                    <p className="text-on-surface-variant text-sm">
                      Find any documentation agent in our global community ledger.
                    </p>
                  </div>
                </div>
                <div className="bg-surface-container p-8 rounded-xl border border-outline-variant/15 flex flex-col gap-6">
                  <div className="flex justify-between items-start">
                    <span className="font-label text-3xl font-bold text-outline-variant/30">02</span>
                    <span className="material-symbols-outlined text-primary text-3xl">forum</span>
                  </div>
                  <div>
                    <h4 className="font-headline font-medium text-lg mb-2">Chat</h4>
                    <p className="text-on-surface-variant text-sm">
                      Ask complex architectural questions. Get code snippets and configuration maps.
                    </p>
                  </div>
                </div>
                <div className="md:col-span-2 bg-gradient-to-r from-surface-container to-surface-container-high p-8 rounded-xl border border-outline-variant/15 flex flex-col md:flex-row gap-8 items-center">
                  <div className="flex-shrink-0 w-16 h-16 rounded-full bg-secondary-container flex items-center justify-center">
                    <span className="material-symbols-outlined text-primary text-3xl">add_circle</span>
                  </div>
                  <div className="flex-grow">
                    <span className="font-label text-[10px] uppercase tracking-widest text-primary mb-1 block">Phase 03</span>
                    <h4 className="font-headline font-medium text-lg mb-2">Create &amp; Contribute</h4>
                    <p className="text-on-surface-variant text-sm max-w-lg">
                      Upload your own documentation URL. Our engine shreds the content
                      into a high-fidelity vector store for the community.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── CTA Banner ────────────────────────────────────────────────── */}
        <section className="px-8 pb-32">
          <div className="max-w-6xl mx-auto">
            <div className="relative overflow-hidden bg-gradient-to-br from-primary-container to-primary rounded-2xl p-12 flex flex-col md:flex-row items-center justify-between gap-8 text-center md:text-left">
              <div className="absolute -top-24 -right-24 w-96 h-96 bg-white/20 blur-[80px] rounded-full pointer-events-none" />
              <div className="relative z-10 max-w-xl">
                <h2 className="text-3xl md:text-4xl font-headline font-bold text-on-primary-container mb-4">
                  Ready to operationalize your knowledge?
                </h2>
                <p className="text-on-primary-fixed-variant font-medium">
                  Join engineers building specialized agents for their teams and the world.
                </p>
              </div>
              <div className="relative z-10">
                <Link href="/create">
                  <button className="bg-surface text-on-surface px-8 h-14 rounded-xl font-label text-sm font-bold uppercase tracking-widest flex items-center gap-3 hover:bg-surface-bright transition-colors">
                    Build your own Agent
                    <span className="material-symbols-outlined text-sm">arrow_forward</span>
                  </button>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
