/**
 * app/auth/callback/route.ts — OAuth callback handler
 *
 * When a user signs in with Google (or clicks the email confirmation link),
 * Supabase redirects them to this URL with a `code` query parameter.
 *
 * This route exchanges the code for a session and sets the auth cookie,
 * then redirects the user to their intended destination.
 *
 * This pattern is required by Supabase's Auth with PKCE flow
 * (Proof Key for Code Exchange), which is the secure standard for OAuth in SPAs.
 */

import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (code) {
    const cookieStore = cookies();

    // Create a server-side Supabase client that can read/write cookies
    // This is required for the PKCE code exchange to work in Next.js App Router
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          get(name: string) {
            return cookieStore.get(name)?.value;
          },
          set(name: string, value: string, options: Record<string, unknown>) {
            cookieStore.set({ name, value, ...options });
          },
          remove(name: string, options: Record<string, unknown>) {
            cookieStore.delete({ name, ...options });
          },
        },
      }
    );

    // Exchange the OAuth code for a user session
    // This sets the auth cookie automatically via the cookie handlers above
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // If something went wrong, redirect to login with an error indicator
  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
