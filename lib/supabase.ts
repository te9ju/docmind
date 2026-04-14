/**
 * lib/supabase.ts — Supabase client setup
 *
 * We create TWO different Supabase clients:
 *
 * 1. `createSupabaseBrowserClient` — uses the anon (public) key.
 *    Safe to use in Client Components. RLS policies enforce access control.
 *
 * 2. `createSupabaseAdminClient` / `supabaseAdmin` — uses the service_role key.
 *    Bypasses RLS. ONLY use in API routes and the crawler (server-side).
 *
 * BUILD-TIME SAFETY:
 *   Next.js SSR-renders all pages (including "use client" components) during
 *   `next build` to generate the initial HTML shell. Environment variables are
 *   not available at build time — only at runtime. If we throw on missing env
 *   vars at init time, the build fails.
 *
 *   Solution:
 *   - Browser client: no validation at init — the Supabase SDK accepts empty
 *     strings without throwing, and actual API calls (which need the keys) only
 *     happen in the browser at runtime, where env vars ARE set.
 *   - Admin client: validated and lazily initialized via a Proxy so the check
 *     only runs when a method is actually called (which never happens at build time).
 */

import { createClient } from "@supabase/supabase-js";
import { createBrowserClient } from "@supabase/ssr";

// ─── Browser client ───────────────────────────────────────────────────────────
//
// No env var validation here — createBrowserClient accepts empty strings without
// throwing. The SDK will fail gracefully on the actual network request if keys
// are wrong, which only happens in the browser where env vars ARE present.
//
export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""
  );
}

// ─── Server / Admin client ────────────────────────────────────────────────────
//
// Validated and lazily initialized. This is only called at runtime (in API routes
// and the crawler), never during static page generation at build time.
//
export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. " +
        "These are required for server-side operations. Add them to .env.local"
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      // Server-side client doesn't need token refresh or session persistence
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

// ─── Convenience singleton ────────────────────────────────────────────────────
// Lazily initialized. Every property access goes through the Proxy,
// which initializes the real client on first use (at runtime, not build time).
let _adminClient: ReturnType<typeof createSupabaseAdminClient> | null = null;

function getAdminClient() {
  if (!_adminClient) {
    _adminClient = createSupabaseAdminClient();
  }
  return _adminClient;
}

export const supabaseAdmin = new Proxy(
  {} as ReturnType<typeof createSupabaseAdminClient>,
  {
    get(_target, prop) {
      const client = getAdminClient();
      const value = (client as unknown as Record<string | symbol, unknown>)[prop];
      return typeof value === "function" ? value.bind(client) : value;
    },
  }
);
