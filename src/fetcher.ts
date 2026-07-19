import { config } from "./config";
import { logger } from "./logger";

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Plain HTTP engine — fast, perfect for static/server-rendered sites. */
async function httpFetch(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": config.userAgent, "Accept": "text/html" },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/** Playwright engine — for JS-rendered sites. Lazy-loaded so the tool runs
 *  even when Playwright/browsers are not installed. */
let browserPromise: Promise<import("playwright").Browser> | null = null;
async function getBrowser(): Promise<import("playwright").Browser> {
  if (!browserPromise) {
    const { chromium } = await import("playwright");
    browserPromise = chromium.launch({ headless: true }).catch((e) => {
      browserPromise = null;
      throw e;
    });
  }
  return browserPromise;
}
async function playwrightFetch(url: string): Promise<string> {
  const browser = await getBrowser();
  const page = await browser.newPage({ userAgent: config.userAgent });
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: config.timeoutMs });
    return await page.content();
  } finally {
    await page.close();
  }
}

export async function closeBrowser(): Promise<void> {
  if (browserPromise) {
    try {
      const b = await browserPromise;
      await b.close();
    } catch {
      /* ignore */
    }
    browserPromise = null;
  }
}

/** Resolve the engine once. `auto` really launches a browser and falls back to
 *  HTTP if that fails; explicit `playwright` fails loudly if unavailable. */
let resolvedEngine: "http" | "playwright" | null = null;
async function resolveEngine(): Promise<"http" | "playwright"> {
  if (resolvedEngine) return resolvedEngine;
  if (config.engine === "http") {
    resolvedEngine = "http";
    logger.info("engine_selected", { engine: "http", reason: "configured" });
    return resolvedEngine;
  }
  try {
    await getBrowser();
    resolvedEngine = "playwright";
    logger.info("engine_selected", { engine: "playwright", reason: config.engine });
  } catch (err) {
    if (config.engine === "playwright") {
      logger.error("engine_unavailable", { engine: "playwright", error: String(err) });
      throw err;
    }
    resolvedEngine = "http";
    logger.warn("engine_fallback", { to: "http", from: "playwright", error: String(err) });
  }
  return resolvedEngine;
}

/** Fetch a URL as HTML with retry + exponential backoff and jitter. */
export async function fetchHtml(url: string): Promise<string> {
  const engine = await resolveEngine();
  let lastErr: unknown;
  for (let attempt = 1; attempt <= config.maxRetries; attempt++) {
    try {
      const html = engine === "playwright" ? await playwrightFetch(url) : await httpFetch(url);
      logger.info("fetch_ok", { url, engine, attempt, bytes: html.length });
      return html;
    } catch (err) {
      lastErr = err;
      const backoff = Math.round(500 * 2 ** (attempt - 1) + Math.random() * 250);
      logger.warn("fetch_retry", { url, attempt, error: String(err), backoffMs: backoff });
      if (attempt < config.maxRetries) await sleep(backoff);
    }
  }
  logger.error("fetch_failed", { url, attempts: config.maxRetries, error: String(lastErr) });
  throw new Error(`fetch failed after ${config.maxRetries} attempts: ${url}`);
}
