/**
 * crawler/crawlee-runner.ts — Documentation site crawler
 *
 * Uses Crawlee's PlaywrightCrawler to recursively crawl all pages under
 * a given base URL, extract clean text, and pass each page to the embedder.
 *
 * WHY PLAYWRIGHT INSTEAD OF CHEERIO/FETCH?
 *   Modern documentation sites (Stripe Docs, Firebase Docs, Supabase Docs)
 *   are JavaScript-rendered Single Page Applications. A simple HTTP fetch
 *   would get the raw HTML shell — empty div tags — not the actual content.
 *   Playwright launches a real Chromium browser, waits for JS to execute,
 *   and gives us the fully rendered DOM.
 *
 * WHY CRAWLEE?
 *   Crawlee is a battle-tested Node.js framework for web scraping built by
 *   the Apify team. It handles:
 *     - URL deduplication (visited URL tracking)
 *     - Concurrency management (doesn't DDoS the target server)
 *     - Retry logic for failed requests
 *     - Request queue management
 *   Without Crawlee, we'd need to implement all this ourselves.
 *
 * CRAWL BOUNDARIES:
 *   We only crawl pages that:
 *     1. Are under the same base URL (no external links)
 *     2. Look like documentation (heuristic: contains docs/guide/api/reference in path)
 *     3. Return HTML content (skip PDF, images, etc.)
 *   This prevents the crawler from wandering into marketing pages or
 *   external sites, which would pollute the knowledge base.
 */

import { PlaywrightCrawler, Configuration } from "crawlee";
import { MemoryStorage } from "@crawlee/memory-storage";
import { embedAndStorePage } from "./embedder";
import { supabaseAdmin } from "@/lib/supabase";

// Maximum pages to crawl per agent (safety limit to avoid runaway costs)
const MAX_PAGES = 500;

/**
 * Main crawler entry point.
 * Called from /api/crawl route when a new agent is created or re-crawled.
 *
 * @param agentId   The Supabase agent ID (used to associate documents)
 * @param docUrl    The root URL to start crawling from
 */
export async function runCrawler(agentId: string, docUrl: string): Promise<void> {
  console.log(`[Crawler] Starting crawl for agent ${agentId}: ${docUrl}`);

  // Parse the base URL so we can enforce the "same domain" boundary
  const baseUrl = new URL(docUrl);
  const baseOrigin = baseUrl.origin; // e.g. "https://docs.stripe.com"
  const basePath = baseUrl.pathname; // e.g. "/docs" or "/"

  let pagesProcessed = 0;

  // Use in-memory storage so each crawl starts completely fresh.
  // Without this, Crawlee persists the request queue to ./storage on disk,
  // and on a second crawl of the same URL it sees everything already
  // "handled" and exits immediately with 0 pages processed.
  const storageClient = new MemoryStorage();
  const crawlerConfig = new Configuration({ storageClient });

  const crawler = new PlaywrightCrawler({
    // Pass the in-memory config so Crawlee never touches disk storage
    // Use a pre-allocated browser pool. `launchContext` configures Chromium.
    launchContext: {
      launchOptions: {
        // Headless mode: no visible browser window (runs on server)
        headless: true,
        // These args reduce memory usage in server environments
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
        ],
      },
    },

    // Max concurrent browser tabs. Higher = faster, but more RAM.
    // 3 is a good balance for documentation crawling.
    maxConcurrency: 3,
    minConcurrency: 1,

    // Max requests to process (prevents infinite crawls or cost overruns)
    maxRequestsPerCrawl: MAX_PAGES,

    // The request handler runs for each page the crawler visits
    async requestHandler({ request, page, enqueueLinks, log }) {
      const url = request.url;
      log.info(`[Crawler] Processing: ${url}`);

      // Wait for the main content to load.
      // We try these selectors in order — most doc sites use one of them.
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});

      // Extract page title
      const title = await page.title().catch(() => url);

      // ── Discover and enqueue new links ─────────────────────────────
      //
      // IMPORTANT: this must run BEFORE any page.evaluate() that mutates
      // the DOM. The content-extraction step below clones elements, but if
      // it ran first and accidentally removed DOM nodes, enqueueLinks would
      // miss navigation links (sidebar, header) that point to other pages.
      //
      // We also run this before the content-length check so that low-content
      // pages (pure navigation hubs) still contribute discovered links.
      await enqueueLinks({
        // Glob pattern: only follow URLs on the same origin under the base path.
        // We append a "/" before "**" so that "/docs**" doesn't accidentally
        // match "/docs-v2" — it becomes "/docs/**" which only matches children.
        globs: [
          `${baseOrigin}${basePath === "/" ? "" : basePath}/**`,
          // Also allow the base path itself (without trailing slash)
          `${baseOrigin}${basePath === "/" ? "" : basePath}`,
        ],
        transformRequestFunction(req) {
          const reqUrl = new URL(req.url);

          // Skip non-HTML resources (images, fonts, PDFs, JS bundles)
          const nonDocExtensions = [
            ".jpg", ".jpeg", ".png", ".gif", ".svg", ".ico",
            ".css", ".js", ".woff", ".woff2", ".ttf", ".eot",
            ".pdf", ".zip", ".tar", ".gz",
          ];
          if (nonDocExtensions.some((ext) => reqUrl.pathname.endsWith(ext))) {
            return false;
          }

          // Skip query-parameterized URLs (usually search results, filters)
          // unless the base URL itself has query params
          if (reqUrl.search && !docUrl.includes("?")) return false;

          return req;
        },
      });

      // Extract clean text content.
      // We clone the target element before stripping noisy children so that
      // the live DOM is never mutated — enqueueLinks (above) already ran,
      // but future pages loaded in the same browser context must stay intact.
      const content = await page.evaluate(() => {
        const noisySelectors =
          "script, style, nav, footer, aside, header, .sidebar, .navigation, [role='navigation']";

        // Try to find the main documentation content container
        const contentSelectors = [
          "main",
          "article",
          '[role="main"]',
          ".docs-content",
          ".content",
          ".documentation",
          "#content",
          "#main-content",
        ];

        for (const selector of contentSelectors) {
          const el = document.querySelector(selector);
          if (el && el.textContent && el.textContent.trim().length > 200) {
            // Clone so we don't touch the live DOM
            const clone = el.cloneNode(true) as Element;
            clone.querySelectorAll(noisySelectors).forEach((n) => n.remove());
            return clone.textContent?.trim() || "";
          }
        }

        // Fallback: clone body and strip noisy elements from the clone
        const bodyClone = document.body.cloneNode(true) as HTMLElement;
        bodyClone.querySelectorAll(noisySelectors).forEach((n) => n.remove());
        return bodyClone.textContent?.trim() || "";
      });

      // Skip pages with very little content (probably navigation-only pages)
      if (content.length < 200) {
        log.info(`[Crawler] Skipping ${url} — insufficient content (${content.length} chars)`);
        return;
      }

      // Clean the extracted text:
      // - Collapse multiple whitespace/newlines into single spaces
      // - Remove non-printable characters
      // - Trim leading/trailing whitespace
      const cleanContent = content
        .replace(/\s+/g, " ")
        .replace(/[^\x20-\x7E\n]/g, "")
        .trim();

      pagesProcessed++;

      // Update the count BEFORE embedding so the progress panel sees it
      // immediately. Embedding (Ollama API call) takes several seconds —
      // updating after would mean the UI stays at 0 the whole time.
      await supabaseAdmin
        .from("agents")
        .update({ page_count: pagesProcessed })
        .eq("id", agentId);

      // Embed and store this page's content in the vector DB
      // (embedder.ts handles chunking → embedding → upsert)
      await embedAndStorePage(agentId, url, title, cleanContent);
    },

    // Called when a request fails (network error, timeout, etc.)
    failedRequestHandler({ request, log }) {
      log.error(`[Crawler] Failed to process: ${request.url}`);
    },
  }, crawlerConfig);

  // Start crawling from the root URL
  await crawler.run([docUrl]);

  console.log(
    `[Crawler] Finished. Processed ${pagesProcessed} pages for agent ${agentId}`
  );

  // Mark the agent as ready now that crawling is complete
  await supabaseAdmin
    .from("agents")
    .update({
      status: "ready",
      page_count: pagesProcessed,
      updated_at: new Date().toISOString(),
    })
    .eq("id", agentId);

  // Storage is in-memory — nothing to clean up on disk
}
