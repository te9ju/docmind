/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow images from external URLs that Supabase Storage or logo URLs may use
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" },
    ],
  },

  // The crawler (crawler/ directory) uses Node.js-only modules like `fs` and
  // Playwright. We tell Next.js not to try to bundle those for the browser edge runtime.
  // This only affects the `crawler/` files when imported from API routes.
  experimental: {
    serverComponentsExternalPackages: ["crawlee", "playwright"],
  },
};

export default nextConfig;
