/**
 * app/layout.tsx  — Root Layout
 *
 * This is the single shell that wraps every page in the app.
 * In Next.js App Router, every route is nested inside this layout automatically.
 *
 * Key decisions:
 *  - `class="dark"` on <html>: forces Tailwind's dark mode variants to always activate,
 *    since DocMind is a dark-only app (per the design system).
 *  - Google Fonts are loaded here via <link> tags so they apply to the whole app.
 *  - We do NOT use `next/font` for Inter/Space Grotesk because the Stitch design
 *    uses standard Google Fonts CDN imports, and matching that exactly is simpler.
 */
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DocMind — AI Chatbots for Any Documentation",
  description:
    "Community-driven AI agents trained on official service documentation. Chat with Stripe, Firebase, Supabase, and thousands more.",
  keywords: ["AI", "documentation", "chatbot", "RAG", "developer tools"],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    /*
     * lang="en" for accessibility / SEO
     * class="dark" forces Tailwind darkMode:"class" to activate globally
     */
    <html lang="en" className="dark">
      <head>
        {/* Preconnect speeds up the Google Fonts DNS lookup and TLS handshake */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />

        {/* Inter — headline and body copy */}
        {/* Space Grotesk — label/metadata text (terminal aesthetic) */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;700&display=swap"
          rel="stylesheet"
        />

        {/* Material Symbols Outlined — variable icon font used throughout the UI */}
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-body text-on-surface bg-surface min-h-screen">
        {children}
      </body>
    </html>
  );
}
