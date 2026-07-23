import { describe, it, expect } from "vitest";
import { aggregate, renderReport } from "../src/report";
import { makeBooks } from "./helpers";
import type { Book } from "../src/types";

// 200 books / 12 categories, round-robin. Categories 0..7 get 17 books, 8..11
// get 16; every book in category i is priced i+1 (see makeBooks).
const data = aggregate(makeBooks(200, 12));

describe("aggregate", () => {
  it("counts total books and distinct categories", () => {
    expect(data.total).toBe(200);
    expect(data.catRows).toHaveLength(12);
  });

  it("rolls up each category's book count", () => {
    expect(data.catRows.find((r) => r.cat === "Cat 00")?.count).toBe(17);
    expect(data.catRows.find((r) => r.cat === "Cat 08")?.count).toBe(16);
  });

  it("computes each category's average price", () => {
    expect(data.catRows.find((r) => r.cat === "Cat 00")?.avg).toBe(1);
    expect(data.catRows.find((r) => r.cat === "Cat 11")?.avg).toBe(12);
  });

  it("computes the overall average price", () => {
    expect(data.overallAvg).toBeCloseTo(6.42, 5);
  });

  it("sorts categories by count desc, then name", () => {
    expect(data.catRows[0]).toEqual({ cat: "Cat 00", count: 17, avg: 1 });
    const counts = data.catRows.map((r) => r.count);
    expect(counts).toEqual([...counts].sort((a, b) => b - a)); // non-increasing
  });

  it("carries the dataset currency", () => {
    expect(data.currency).toBe("£");
  });

  it("selects the top 10 rated books, best first", () => {
    expect(data.topRated).toHaveLength(10);
    expect(data.topRated[0].rating).toBe(5);
    for (let i = 1; i < data.topRated.length; i++) {
      const prev = data.topRated[i - 1];
      const cur = data.topRated[i];
      expect(cur.rating).toBeLessThanOrEqual(prev.rating);
      if (cur.rating === prev.rating) expect(cur.price).toBeGreaterThanOrEqual(prev.price);
    }
  });
});

describe("renderReport", () => {
  const html = renderReport(makeBooks(200, 12));

  it("is a self-contained HTML document with the headline stats", () => {
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain(">200</div>"); // books scraped
    expect(html).toContain(">12</div>"); // categories
    expect(html).toContain("£6.42"); // avg price
  });

  it("renders every category and both report sections", () => {
    expect(html).toContain("Average price by category");
    expect(html).toContain("Top-rated books");
    for (let c = 0; c < 12; c++) expect(html).toContain(`Cat ${String(c).padStart(2, "0")}`);
  });

  it("HTML-escapes titles and categories (no injection)", () => {
    const evil: Book[] = [
      { title: `<script>alert("x")</script>`, category: "A & B", price: 1, currency: "£", rating: 5, availability: "In stock", url: "https://x/1" },
    ];
    const out = renderReport(evil);
    expect(out).toContain("&lt;script&gt;");
    expect(out).toContain("A &amp; B");
    expect(out).not.toContain("<script>alert");
  });
});
