import { promises as fs } from "node:fs";
import { pathToFileURL } from "node:url";
import * as cheerio from "cheerio";
import { config } from "./config";
import { logger } from "./logger";
import { fetchHtml, sleep, closeBrowser } from "./fetcher";
import type { Book } from "./types";

const RATINGS: Record<string, number> = { One: 1, Two: 2, Three: 3, Four: 4, Five: 5 };

const abs = (base: string, href: string): string => new URL(href, base).toString();

export function parsePrice(raw: string): { price: number; currency: string } {
  const symbol = raw.match(/[£$€¥]/);
  const num = Number(raw.replace(/[^0-9.]/g, ""));
  return { price: Number.isFinite(num) ? num : 0, currency: symbol ? symbol[0] : "£" };
}

interface QueueItem {
  url: string;
  category: string;
}
interface State {
  seeded: boolean;
  queue: QueueItem[];
  visited: string[];
  books: Book[];
}

async function loadState(resume: boolean): Promise<State> {
  const fresh: State = { seeded: false, queue: [], visited: [], books: [] };
  if (!resume) return fresh;
  try {
    const s = JSON.parse(await fs.readFile(config.paths.stateJson, "utf8")) as State;
    logger.info("resume_loaded", { queued: s.queue.length, visited: s.visited.length, books: s.books.length });
    return s;
  } catch {
    logger.info("resume_no_state", { note: "no prior state, starting fresh" });
    return fresh;
  }
}

async function saveState(s: State): Promise<void> {
  await fs.mkdir(config.paths.cacheDir, { recursive: true });
  await fs.writeFile(config.paths.stateJson, JSON.stringify(s));
}

/** Category name -> URL, read from the homepage sidebar. */
export function parseCategories(html: string, baseUrl: string): QueueItem[] {
  const $ = cheerio.load(html);
  const out: QueueItem[] = [];
  $("div.side_categories ul li ul li a").each((_, el) => {
    const category = $(el).text().trim();
    const href = $(el).attr("href");
    if (href && category) out.push({ url: abs(baseUrl, href), category });
  });
  return out;
}

/** Extract books from one category listing page + its "next" link. */
export function parseListing(html: string, category: string, pageUrl: string): { books: Book[]; nextUrl: string | null } {
  const $ = cheerio.load(html);
  const books: Book[] = [];
  $("article.product_pod").each((_, el) => {
    const a = $(el).find("h3 a");
    const title = (a.attr("title") ?? a.text()).trim();
    const href = a.attr("href");
    const priceRaw = $(el).find(".price_color").first().text().trim();
    const { price, currency } = parsePrice(priceRaw);
    const ratingClass = ($(el).find("p.star-rating").attr("class") ?? "").replace("star-rating", "").trim();
    const availability = $(el).find(".availability").text().trim().replace(/\s+/g, " ");
    books.push({
      title,
      category,
      price,
      currency,
      rating: RATINGS[ratingClass] ?? 0,
      availability,
      url: href ? abs(pageUrl, href) : "",
    });
  });
  const nextHref = $("li.next a").attr("href");
  return { books, nextUrl: nextHref ? abs(pageUrl, nextHref) : null };
}

export function toCsv(books: Book[]): string {
  const headers = ["title", "category", "price", "currency", "rating", "availability", "url"];
  const esc = (v: string | number): string => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = books.map((b) =>
    [b.title, b.category, b.price, b.currency, b.rating, b.availability, b.url].map(esc).join(","),
  );
  return [headers.join(","), ...rows].join("\n") + "\n";
}

export function toJson(books: Book[]): string {
  return JSON.stringify(books, null, 2);
}

async function writeOutputs(books: Book[]): Promise<void> {
  await fs.mkdir(config.paths.dataDir, { recursive: true });
  await fs.writeFile(config.paths.booksJson, toJson(books));
  await fs.writeFile(config.paths.booksCsv, toCsv(books));
  logger.info("outputs_written", { json: config.paths.booksJson, csv: config.paths.booksCsv, count: books.length });
}

async function main(): Promise<void> {
  const resume = process.argv.includes("--resume");
  const state = await loadState(resume);
  const visited = new Set(state.visited);
  const startedAt = Date.now();

  logger.info("scrape_start", { target: config.targetCount, baseUrl: config.baseUrl, resume });

  // Seed the work queue from the homepage sidebar (only once).
  if (!state.seeded) {
    const home = await fetchHtml(config.baseUrl);
    state.queue = parseCategories(home, config.baseUrl);
    state.seeded = true;
    await saveState(state);
    logger.info("categories_found", { count: state.queue.length });
  }

  // Drain the queue politely until the target count is reached.
  while (state.queue.length > 0 && state.books.length < config.targetCount) {
    const item = state.queue.shift()!;
    if (visited.has(item.url)) {
      await saveState(state);
      continue;
    }
    await sleep(config.politeDelayMs);
    const html = await fetchHtml(item.url);
    const { books: pageBooks, nextUrl } = parseListing(html, item.category, item.url);
    for (const b of pageBooks) {
      if (state.books.length >= config.targetCount) break;
      state.books.push(b);
    }
    visited.add(item.url);
    if (nextUrl) state.queue.push({ url: nextUrl, category: item.category });
    state.visited = [...visited];
    await saveState(state); // checkpoint after every page → resume-safe
    logger.info("page_scraped", {
      category: item.category,
      url: item.url,
      pageBooks: pageBooks.length,
      total: state.books.length,
      queued: state.queue.length,
    });
  }

  await writeOutputs(state.books);
  await closeBrowser();
  logger.info("scrape_done", {
    total: state.books.length,
    categories: new Set(state.books.map((b) => b.category)).size,
    elapsedMs: Date.now() - startedAt,
  });
}

// Run directly (`npm run scrape`); stays importable (no auto-run) for tests.
const invokedDirectly = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  main().catch((err) => {
    logger.error("scrape_error", { error: String(err) });
    void closeBrowser();
    process.exitCode = 1;
  });
}
