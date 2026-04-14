"use client";
/**
 * components/Navbar.tsx — Top navigation bar
 *
 * This is a Client Component ("use client") because:
 *   1. We need to read the current URL pathname to highlight the active nav link.
 *   2. We need to call Supabase Auth for sign-in/sign-out.
 *
 * The navbar appears on every page. It's imported into each page layout
 * rather than the root layout, because the Chat page has a different structure
 * (full-height split layout) that doesn't use a top navbar.
 */

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  // createSupabaseBrowserClient() is NOT called here at the component body level.
  // It would run during SSR (Next.js renders "use client" components server-side
  // for the initial HTML), and @supabase/ssr throws if env vars are absent at
  // build time. All Supabase calls live inside useEffect / event handlers instead.

  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();

    supabase.auth.getUser().then(({ data }) => setUser(data.user));

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function handleSignOut() {
    await createSupabaseBrowserClient().auth.signOut();
    router.push("/");
  }

  // Helper: returns true if the given path is the current route
  // Used to apply the active underline style from the design
  function isActive(path: string) {
    return pathname === path || pathname.startsWith(path + "/");
  }

  return (
    /*
     * sticky top-0 z-50: keeps the navbar above page content when scrolling.
     * bg-[#111319] matches the surface color exactly (not surface-container-low)
     * because on the landing page the navbar sits over the hero gradient.
     */
    <nav className="bg-[#111319] w-full top-0 sticky z-50 flex justify-between items-center px-8 h-16 border-b border-outline-variant/10">
      {/* Left side: logo + nav links */}
      <div className="flex items-center gap-8">
        <Link
          href="/"
          className="text-xl font-medium tracking-tight text-on-surface font-headline hover:text-primary transition-colors"
        >
          DocMind
        </Link>

        {/* Navigation links — hidden on mobile (hamburger menu would go here) */}
        <div className="hidden md:flex items-center gap-6 font-body font-medium text-sm">
          <Link
            href="/browse"
            className={
              isActive("/browse")
                ? "text-primary border-b-2 border-primary pb-1 transition-all"
                : "text-on-surface-variant hover:text-on-surface transition-colors"
            }
          >
            Browse
          </Link>
          <Link
            href="/create"
            className={
              isActive("/create")
                ? "text-primary border-b-2 border-primary pb-1 transition-all"
                : "text-on-surface-variant hover:text-on-surface transition-colors"
            }
          >
            Create
          </Link>
          <Link
            href="/dashboard"
            className={
              isActive("/dashboard")
                ? "text-primary border-b-2 border-primary pb-1 transition-all"
                : "text-on-surface-variant hover:text-on-surface transition-colors"
            }
          >
            Dashboard
          </Link>
        </div>
      </div>

      {/* Right side: auth controls */}
      <div className="flex items-center gap-4">
        {user ? (
          // Logged-in state: show user avatar and sign out button
          <>
            <button
              onClick={handleSignOut}
              className="text-sm font-label uppercase tracking-widest text-on-surface-variant hover:text-on-surface transition-colors"
            >
              Sign Out
            </button>
            <Link href="/dashboard">
              {/* Avatar placeholder — initials from email */}
              <div className="w-8 h-8 rounded-full bg-primary-container flex items-center justify-center text-xs font-label font-bold text-on-primary-container border border-outline-variant/30">
                {user.email?.[0].toUpperCase() ?? "U"}
              </div>
            </Link>
          </>
        ) : (
          // Logged-out state: Sign In button
          <Link href="/login">
            <button className="bg-primary-container text-on-primary-container px-6 py-2 rounded-xl font-label uppercase tracking-wider text-xs font-bold hover:opacity-90 transition-all active:scale-95">
              Sign In
            </button>
          </Link>
        )}
      </div>
    </nav>
  );
}
