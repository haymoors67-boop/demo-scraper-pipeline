import { promises as fs } from "node:fs";
import { pathToFileURL } from "node:url";
import { config } from "./config";
import { logger } from "./logger";
import { screenshotHtml } from "./screenshot";
import type { Book } from "./types";

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
const money = (n: number, cur: string): string => `${cur}${n.toFixed(2)}`;
const stars = (n: number): string => "★".repeat(n) + "☆".repeat(Math.max(0, 5 - n));

export interface CatRow {
  cat: string;
  count: number;
  avg: number;
}

export interface ReportData {
  total: number;
  currency: string;
  overallAvg: number;
  catRows: CatRow[];
  topRated: Book[];
}

/** Pure aggregation over the scraped books: totals, per-category rollup, top-rated. */
export function aggregate(books: Book[]): ReportData {
  const total = books.length;
  const currency = books[0]?.currency ?? "£";
  const overallAvg = books.reduce((s, b) => s + b.price, 0) / total;

  const byCat = new Map<string, { count: number; sum: number }>();
  for (const b of books) {
    const e = byCat.get(b.category) ?? { count: 0, sum: 0 };
    e.count++;
    e.sum += b.price;
    byCat.set(b.category, e);
  }
  const catRows = [...byCat.entries()]
    .map(([cat, e]) => ({ cat, count: e.count, avg: e.sum / e.count }))
    .sort((a, b) => b.count - a.count || a.cat.localeCompare(b.cat));

  const topRated = [...books]
    .sort((a, b) => b.rating - a.rating || a.price - b.price || a.title.localeCompare(b.title))
    .slice(0, 10);

  return { total, currency, overallAvg, catRows, topRated };
}

/** Render the self-contained HTML report from the scraped books. */
export function renderReport(books: Book[]): string {
  const { total, currency, overallAvg, catRows, topRated } = aggregate(books);
  const generated = new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";
  const host = new URL(config.baseUrl).host;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Scrape Report — ${escapeHtml(host)}</title>
<style>
  :root { --ink:#1b2330; --muted:#5c6773; --line:#e6e9ee; --accent:#2b6cb0; --gold:#d69e2e; --bg:#f7f8fa; --card:#fff; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:15px/1.5 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif; }
  .wrap { max-width: 960px; margin: 0 auto; padding: 32px 24px 56px; }
  header h1 { margin:0 0 4px; font-size: 24px; }
  header .sub { color: var(--muted); font-size: 13px; }
  .cards { display:flex; gap:16px; flex-wrap:wrap; margin: 24px 0 8px; }
  .card { flex:1 1 160px; background:var(--card); border:1px solid var(--line); border-radius:10px; padding:16px 18px; }
  .card .k { color:var(--muted); font-size:12px; text-transform:uppercase; letter-spacing:.04em; }
  .card .v { font-size:26px; font-weight:600; margin-top:4px; }
  h2 { font-size:16px; margin:32px 0 12px; }
  table { width:100%; border-collapse:collapse; background:var(--card); border:1px solid var(--line); border-radius:10px; overflow:hidden; }
  th, td { text-align:left; padding:10px 14px; border-bottom:1px solid var(--line); font-size:14px; }
  th { background:#eef1f5; color:var(--muted); font-weight:600; font-size:12px; text-transform:uppercase; letter-spacing:.03em; }
  th.num, td.num { text-align:right; font-variant-numeric: tabular-nums; }
  tr:last-child td { border-bottom:none; }
  .stars { color:var(--gold); letter-spacing:1px; white-space:nowrap; }
  footer { color:var(--muted); font-size:12px; margin-top:28px; }
  a { color:var(--accent); text-decoration:none; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>Web Scrape Report</h1>
    <div class="sub">Source: <a href="${escapeHtml(config.baseUrl)}">${escapeHtml(config.baseUrl)}</a> &middot; generated ${escapeHtml(generated)}</div>
  </header>

  <div class="cards">
    <div class="card"><div class="k">Books scraped</div><div class="v">${total}</div></div>
    <div class="card"><div class="k">Categories</div><div class="v">${catRows.length}</div></div>
    <div class="card"><div class="k">Avg price</div><div class="v">${escapeHtml(money(overallAvg, currency))}</div></div>
  </div>

  <h2>Average price by category</h2>
  <table>
    <thead><tr><th>Category</th><th class="num">Books</th><th class="num">Avg price</th></tr></thead>
    <tbody>
      ${catRows
        .map((r) => `<tr><td>${escapeHtml(r.cat)}</td><td class="num">${r.count}</td><td class="num">${escapeHtml(money(r.avg, currency))}</td></tr>`)
        .join("\n      ")}
    </tbody>
  </table>

  <h2>Top-rated books</h2>
  <table>
    <thead><tr><th>Title</th><th>Category</th><th>Rating</th><th class="num">Price</th></tr></thead>
    <tbody>
      ${topRated
        .map(
          (b) =>
            `<tr><td>${escapeHtml(b.title)}</td><td>${escapeHtml(b.category)}</td><td class="stars" title="${b.rating}/5">${stars(b.rating)}</td><td class="num">${escapeHtml(money(b.price, b.currency))}</td></tr>`,
        )
        .join("\n      ")}
    </tbody>
  </table>

  <footer>Generated by demo-scraper-pipeline &middot; ${total} records &middot; polite crawl with retry/backoff &amp; resume support.</footer>
</div>
</body>
</html>
`;
}

async function main(): Promise<void> {
  const books = JSON.parse(await fs.readFile(config.paths.booksJson, "utf8")) as Book[];
  if (books.length === 0) throw new Error("no books in data/books.json — run `npm run scrape` first");

  const html = renderReport(books);
  await fs.mkdir(config.paths.reportDir, { recursive: true });
  await fs.writeFile(config.paths.reportHtml, html);
  const categories = new Set(books.map((b) => b.category)).size;
  logger.info("report_written", { html: config.paths.reportHtml, categories, books: books.length });

  await screenshotHtml(config.paths.reportHtml, config.paths.reportPng);
}

// Run directly (`npm run report`); stays importable (no auto-run) for tests.
const invokedDirectly = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  main().catch((err) => {
    logger.error("report_error", { error: String(err) });
    process.exitCode = 1;
  });
}
