import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Output root — the repo by default; override with SCRAPER_ROOT to relocate all
// inputs/outputs (used by the offline test suite to write into a temp dir).
export const ROOT = process.env.SCRAPER_ROOT
  ? path.resolve(process.env.SCRAPER_ROOT)
  : path.resolve(__dirname, "..");

/**
 * All knobs are env-overridable so the same pipeline adapts to a client's site
 * without code changes (target site, politeness, retries, engine).
 */
export const config = {
  baseUrl: process.env.SCRAPER_BASE_URL ?? "https://books.toscrape.com/",
  targetCount: Number(process.env.SCRAPER_TARGET ?? 200), // >= 100
  engine: (process.env.SCRAPER_ENGINE ?? "auto") as "auto" | "http" | "playwright",
  politeDelayMs: Number(process.env.SCRAPER_DELAY_MS ?? 400),
  maxRetries: Number(process.env.SCRAPER_RETRIES ?? 3),
  timeoutMs: Number(process.env.SCRAPER_TIMEOUT_MS ?? 20000),
  userAgent:
    process.env.SCRAPER_UA ??
    "demo-scraper-pipeline/1.0 (polite crawler; contact via freelance platform)",
  paths: {
    dataDir: path.join(ROOT, "data"),
    reportDir: path.join(ROOT, "report"),
    cacheDir: path.join(ROOT, ".cache"),
    booksJson: path.join(ROOT, "data", "books.json"),
    booksCsv: path.join(ROOT, "data", "books.csv"),
    stateJson: path.join(ROOT, ".cache", "state.json"),
    reportHtml: path.join(ROOT, "report", "report.html"),
    reportPng: path.join(ROOT, "report", "report.png"),
  },
};
