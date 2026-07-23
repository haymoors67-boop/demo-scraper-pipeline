# Web Scraping Pipeline — demo

A small, production-shaped web-scraping pipeline: it crawls a catalogue **politely**, cleans the data into **CSV + JSON**, and generates a **readable HTML report** (with a headless screenshot). Built in TypeScript on Node.

> **Scope:** a command-line pipeline (crawl → clean → report) — not a long-running server or web app. It runs on demand, writes files, and exits.

> **Demo target:** [books.toscrape.com](https://books.toscrape.com) — a sandbox site built for scraping practice. The same pipeline points at a real client site by changing a few selectors and one environment variable (see [How it adapts to your site](#how-it-adapts-to-your-site)).

**This demo run:** 200 books across 12 categories in ~21 seconds over 13 polite requests — clean CSV/JSON + the report below.

---

## What you get

- **Clean structured data** — every record has `title, category, price, currency, rating, availability, url`, exported as both [`data/books.csv`](data/books.csv) and [`data/books.json`](data/books.json).
- **An HTML report** — totals, average price per category, and a top-rated table. See [`report/report.html`](report/report.html).
- **A screenshot of the report**, rendered headlessly:

![Scrape report](report/report.png)

---

## Quick start

```bash
npm install          # install dependencies
npm test             # run the offline test suite — the acceptance proof (35 tests)
npm run scrape       # crawl the live practice site -> data/books.csv + data/books.json
npm run report       # build the report -> report/report.html + report/report.png
```

Requires **Node 20+**. That's it — no database, no services.

> The report screenshot uses a headless browser. If you only need the HTML (no PNG) or you're on a minimal server, run `npx playwright install chromium` once, or ignore the screenshot step — the HTML report is generated either way.

---

## Tests

```bash
npm test            # vitest — 35 tests, fully offline (~4s)
npm run typecheck   # tsc --noEmit
```

The suite is **deterministic and offline** — it makes zero network calls, so it runs anywhere (CI, a fresh clone, an aeroplane):

- **Parser** — real captured `books.toscrape.com` HTML fixtures (`tests/fixtures/`) → asserted records, pagination links, and HTML-entity decoding.
- **CSV / JSON writers** — header + shape, quote/comma/newline escaping, and round-trips through a temp directory on disk.
- **Aggregation** — a 200-book / 12-category fixture → per-category roll-ups, averages, sorting, and top-rated selection.
- **Report CLI smoke** — drives the real `report` command end-to-end against a fixture dataset (redirected to a temp dir via `SCRAPER_ROOT`), asserting a valid `report.html` and a clean exit-1 on empty input.

> The **live scrape** (`npm run scrape`, which fetches [books.toscrape.com](https://books.toscrape.com) — a public site built for scraping practice) is a **manual smoke**, deliberately *not* part of the automated suite, which must stay network-free.

---

## How it adapts to your site

Two things change per site — nothing else:

1. **The selectors** — in `src/scrape.ts`, `parseCategories()` and `parseListing()` hold the CSS selectors for *this* site. Point them at your site's markup and the rest of the pipeline (crawl, retry, clean, export, report) is unchanged.
2. **Configuration** — everything else is an environment variable, no code edits:

| variable | default | purpose |
|----------|---------|---------|
| `SCRAPER_BASE_URL` | `https://books.toscrape.com/` | the site to crawl |
| `SCRAPER_TARGET` | `200` | how many records to collect |
| `SCRAPER_ENGINE` | `auto` | `http` (static/server-rendered) · `playwright` (JS-rendered) · `auto` (try browser, fall back to HTTP) |
| `SCRAPER_DELAY_MS` | `400` | polite delay between requests |
| `SCRAPER_RETRIES` | `3` | attempts per URL before giving up |

**Two engines, one pipeline.** Static or server-rendered sites use the fast **HTTP** engine; JavaScript-rendered apps use the **Playwright** engine (a real headless browser). `auto` picks the browser when one is available and silently falls back to HTTP when it isn't — so the tool always runs.

```bash
SCRAPER_BASE_URL="https://example.com/" SCRAPER_ENGINE=http SCRAPER_TARGET=500 npm run scrape
```

---

## Why it's reliable (the parts that matter in production)

- **Retry with exponential backoff + jitter** — transient network/5xx errors don't kill the run.
- **Polite crawling** — configurable delay and a descriptive User-Agent; it doesn't hammer the target.
- **Resume support** — progress is checkpointed after every page to `.cache/state.json`. Re-run with `--resume` and it continues where it stopped instead of starting over:
  ```bash
  npm run scrape -- --resume
  ```
- **Structured logs** — one JSON object per line (greppable, pipe into any log tool):
  ```json
  {"ts":"…","level":"info","event":"page_scraped","category":"Travel","total":11,"queued":49}
  ```
- **Safe CSV** — titles with commas/quotes are properly escaped.

---

## Project structure

```
src/
  config.ts      env-driven configuration (site, target, engine, politeness)
  logger.ts      structured JSON logging
  fetcher.ts     HTTP + Playwright engines, retry/backoff, auto-fallback
  scrape.ts      crawl orchestration, parsing, resume, CSV/JSON export
  report.ts      HTML report generation
  screenshot.ts  headless screenshot of the report
tests/           vitest suite + captured HTML fixtures (offline)
data/            output: books.csv, books.json   (sample committed)
report/          output: report.html, report.png (sample committed)
```

## Dependencies & licenses

All permissive — safe to use in commercial work.

| package | license | role |
|---------|---------|------|
| cheerio | MIT | HTML parsing |
| playwright | Apache-2.0 | headless-browser engine + screenshot |
| tsx | MIT | run TypeScript directly (dev) |
| typescript | Apache-2.0 | types (dev) |
| @types/node | MIT | Node types (dev) |
| vitest | MIT | test runner (dev) |

## A note on responsible scraping

This demo targets a site explicitly built for scraping practice. For any real site, respect its `robots.txt` and Terms of Service, keep request rates polite, and only collect data you're permitted to. The pipeline's polite-delay and retry settings exist to make that easy.
