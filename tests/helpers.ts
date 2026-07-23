import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Book } from "../src/types";

const here = path.dirname(fileURLToPath(import.meta.url));

/** Read a captured HTML fixture (real books.toscrape.com markup). */
export function fixture(name: string): Promise<string> {
  return fs.readFile(path.join(here, "fixtures", name), "utf8");
}

/**
 * Deterministic dataset: `count` books spread round-robin across `cats`
 * categories. By construction every book in category *i* is priced `i + 1`, so
 * that category's average price is exactly `i + 1` — which lets the aggregation
 * tests assert real numbers without re-deriving them from the same input.
 *
 * Defaults (200 books / 12 categories) mirror the demo's headline run.
 */
export function makeBooks(count = 200, cats = 12): Book[] {
  const books: Book[] = [];
  for (let k = 0; k < count; k++) {
    const c = k % cats;
    books.push({
      title: `Book ${String(k).padStart(3, "0")}`,
      category: `Cat ${String(c).padStart(2, "0")}`,
      price: c + 1,
      currency: "£",
      rating: (k % 5) + 1, // cycles 1..5
      availability: "In stock",
      url: `https://example.test/book/${k}`,
    });
  }
  return books;
}
