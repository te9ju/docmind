"use client";
// Check redirect param at request time, never cache this page
export const dynamic = "force-dynamic";
/**
 * app/login/page.tsx — Authentication page
 *
 * Handles both email/password and Google OAuth login using Supabase Auth.
 * After successful login, redirects to the `redirect` query param or /dashboard.
 *
 * Why Supabase Auth?
 *   - Built-in support for email/password, OAuth providers, magic links
 *   - JWT tokens stored in cookies, compatible with Next.js App Router SSR
 *   - Row Level Security in the DB knows who the user is via auth.uid()
 *
 * Why Suspense around LoginContent?
 *   Next.js 14 requires any component that calls useSearchParams() to be
 *   wrapped in a <Suspense> boundary. Without it, the build fails with:
 *   "useSearchParams() should be wrapped in a suspense boundary at page /login"
 *   The fix: extract the stateful login UI into LoginContent, and export a
 *   thin LoginPage shell that wraps it in <Suspense>.
 */

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/dashboard";
  // createSupabaseBrowserClient() is called inside event handlers / callbacks only —
  // never at the component body level — so it never runs during SSR at build time.

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    const supabase = createSupabaseBrowserClient();

    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) throw error;
        setMessage("Check your email for a confirmation link!");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        router.push(redirectTo);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogleAuth() {
    setError(null);
    const { error } = await createSupabaseBrowserClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${redirectTo}`,
      },
    });
    if (error) setError(error.message);
  }

  return (
    <div className="min-h-screen bg-surface flex flex-col items-center justify-center px-6">
      {/* Background glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-primary-container/10 blur-[100px] pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        {/* Logo */}
        <Link href="/" className="block text-center mb-10">
          <span className="text-2xl font-headline font-medium text-on-surface hover:text-primary transition-colors">
            DocMind
          </span>
        </Link>

        <div className="bg-surface-container p-8 rounded-2xl border border-outline-variant/10 shadow-2xl">
          <h2 className="text-2xl font-headline font-medium text-on-surface mb-2">
            {isSignUp ? "Create account" : "Welcome back"}
          </h2>
          <p className="text-on-surface-variant text-sm mb-8">
            {isSignUp
              ? "Join the community and start creating agents."
              : "Sign in to access your agents and dashboard."}
          </p>

          {/* Google OAuth button */}
          <button
            onClick={handleGoogleAuth}
            className="w-full bg-surface-container-high border border-outline-variant/20 rounded-xl py-3 px-6 flex items-center justify-center gap-3 text-on-surface font-body font-medium text-sm hover:bg-surface-container-highest transition-colors mb-6"
          >
            {/* Google icon SVG */}
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
              <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/>
              <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
              <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
            </svg>
            Continue with Google
          </button>

          {/* Divider */}
          <div className="flex items-center gap-4 mb-6">
            <div className="flex-1 h-px bg-outline-variant/20" />
            <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant/40">or</span>
            <div className="flex-1 h-px bg-outline-variant/20" />
          </div>

          {/* Email/password form */}
          <form onSubmit={handleEmailAuth} className="space-y-4">
            <div className="flex flex-col gap-2">
              <label className="font-label text-xs uppercase tracking-wider text-on-surface-variant">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="dev@example.com"
                required
                className="bg-surface-container-low border-none rounded-xl p-4 text-on-surface placeholder:text-outline-variant text-sm focus:ring-2 focus:ring-primary-container outline-none"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label className="font-label text-xs uppercase tracking-wider text-on-surface-variant">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="bg-surface-container-low border-none rounded-xl p-4 text-on-surface placeholder:text-outline-variant text-sm focus:ring-2 focus:ring-primary-container outline-none"
              />
            </div>

            {error && (
              <div className="p-3 bg-error-container/20 border border-error/20 rounded-xl">
                <p className="text-error text-xs font-label">{error}</p>
              </div>
            )}

            {message && (
              <div className="p-3 bg-primary/10 border border-primary/20 rounded-xl">
                <p className="text-primary text-xs font-label">{message}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full gradient-primary text-on-primary-container py-3 rounded-xl font-headline font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-90 transition-all active:scale-[0.98]"
            >
              {isLoading ? "..." : isSignUp ? "Create Account" : "Sign In"}
            </button>
          </form>

          {/* Toggle sign in / sign up */}
          <p className="text-center text-on-surface-variant text-sm mt-6">
            {isSignUp ? "Already have an account?" : "Don't have an account?"}{" "}
            <button
              onClick={() => { setIsSignUp(!isSignUp); setError(null); setMessage(null); }}
              className="text-primary hover:underline font-medium"
            >
              {isSignUp ? "Sign In" : "Sign Up"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

// Thin shell that satisfies Next.js 14's Suspense requirement for useSearchParams().
// The fallback renders the same background so there's no layout shift while
// the search params are being read on the client.
export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-surface" />}>
      <LoginContent />
    </Suspense>
  );
}
