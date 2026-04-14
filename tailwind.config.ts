/**
 * tailwind.config.ts
 *
 * This is the single source of truth for the DocMind design system.
 * Every color, radius, and font family defined here maps directly to
 * the Material Design 3 tokens exported from Google Stitch (docmind_neon/DESIGN.md).
 *
 * Why Material Design 3 tokens?
 *   MD3 uses semantic role names (e.g. "on-surface", "surface-container") rather than
 *   raw hex values. This means your components stay readable — `bg-surface-container`
 *   communicates intent, not just a shade. If the palette changes, you update one place.
 *
 * Why darkMode: "class"?
 *   The HTML root has `class="dark"` baked in from the Stitch export. We use class-based
 *   dark mode so we can force the dark theme without relying on OS preference.
 */
import type { Config } from "tailwindcss";

const config: Config = {
  // Force dark mode by looking for the `dark` class on <html>
  darkMode: "class",

  // Tell Tailwind where to scan for class names so it can tree-shake unused styles
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],

  theme: {
    extend: {
      // ─── Color palette (MD3 tokens from DESIGN.md) ──────────────────────────
      // The "surface hierarchy" is the core of the dark theme depth system:
      //   surface-container-lowest → surface-container-low → surface-container
      //   → surface-container-high → surface-container-highest
      // Each step is ~6-8% lighter, creating perceived depth without shadows.
      colors: {
        "surface-container-highest": "#33343b",
        "outline":                   "#908fa0",
        "secondary-container":       "#42447b",
        "secondary":                 "#c0c1ff",
        "on-secondary":              "#292a60",
        "secondary-fixed":           "#e1e0ff",
        "inverse-surface":           "#e2e2eb",
        "on-primary":                "#1000a9",
        "surface-tint":              "#c0c1ff",
        "secondary-fixed-dim":       "#c0c1ff",
        "surface-dim":               "#111319",
        "on-secondary-fixed":        "#13144a",
        "on-primary-container":      "#0d0096",
        "primary-container":         "#8083ff",
        "inverse-primary":           "#494bd6",
        "on-primary-fixed":          "#07006c",
        "on-surface":                "#e2e2eb",
        "error":                     "#ffb4ab",
        "tertiary-fixed-dim":        "#ffb783",
        "surface-container-high":    "#282a30",
        "primary-fixed-dim":         "#c0c1ff",
        "surface":                   "#111319",
        "on-error-container":        "#ffdad6",
        "on-secondary-container":    "#b2b3f2",
        "error-container":           "#93000a",
        "primary-fixed":             "#e1e0ff",
        "surface-container-low":     "#191b22",
        "on-primary-fixed-variant":  "#2f2ebe",
        "tertiary-fixed":            "#ffdcc5",
        "tertiary-container":        "#d97721",
        "background":                "#111319",
        "outline-variant":           "#464554",
        "surface-variant":           "#33343b",
        "tertiary":                  "#ffb783",
        "primary":                   "#c0c1ff",  // The main accent — an electric periwinkle
        "inverse-on-surface":        "#2e3037",
        "surface-container":         "#1e1f26",
        "on-surface-variant":        "#c7c4d7",
        "surface-bright":            "#373940",
        "surface-container-lowest":  "#0c0e14",
        "on-background":             "#e2e2eb",
        "on-error":                  "#690005",
      },

      // ─── Border radius ───────────────────────────────────────────────────────
      // The design deliberately avoids pill-shaped (9999px) elements.
      // `full` here means "fully rounded card corner" = 0.75rem, not a circle.
      borderRadius: {
        DEFAULT: "0.125rem",
        lg:      "0.25rem",
        xl:      "0.5rem",
        "2xl":   "1rem",
        full:    "0.75rem",
      },

      // ─── Font families ───────────────────────────────────────────────────────
      // Dual personality:
      //   headline/body → Inter  (high readability, editorial weight medium-500)
      //   label         → Space Grotesk  (all-caps terminal aesthetic for metadata)
      fontFamily: {
        headline: ["Inter", "sans-serif"],
        body:     ["Inter", "sans-serif"],
        label:    ["Space Grotesk", "sans-serif"],
      },
    },
  },

  plugins: [],
};

export default config;
