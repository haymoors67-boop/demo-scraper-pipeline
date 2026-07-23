import { describe, it, expect } from "vitest";
import { parsePrice, parseCategories, parseListing } from "../src/scrape";
import { fixture } from "./helpers";

const BASE = "https://books.toscrape.com/";
const TRAVEL_URL = "https://books.toscrape.com/catalogue/category/books/travel_2/index.html";

describe("parsePrice", () => {
  it("parses a pound price and symbol", () => {
    expect(parsePrice("£51.77")).toEqual({ price: 51.77, currency: "£" });
  });

  it("recognises other currency symbols", () => {
    expect(parsePrice("$10.00")).toEqual({ price: 10, currency: "$" });
  });

  it("strips thousands separators and non-numeric noise", () => {
    expect(parsePrice("€1,234.56")).toEqual({ price: 1234.56, currency: "€" });
  });

  it("falls back to price 0 / £ when there is no number or symbol", () => {
    expect(parsePrice("Sold Out")).toEqual({ price: 0, currency: "£" });
  });
});

describe("parseCategories (real homepage fixture)", () => {
  it("reads all 50 sidebar sub-categories", async () => {
    const cats = parseCategories(await fixture("homepage.html"), BASE);
    expect(cats).toHaveLength(50);
  });

  it("resolves each category to an absolute URL with a non-empty name", async () => {
    const cats = parseCategories(await fixture("homepage.html"), BASE);
    for (const c of cats) {
      expect(c.category.length).toBeGreaterThan(0);
      expect(c.url).toMatch(/^https:\/\/books\.toscrape\.com\//);
    }
  });

  it("maps a known category to its absolute URL", async () => {
    const cats = parseCategories(await fixture("homepage.html"), BASE);
    expect(cats).toContainEqual({
      category: "Travel",
      url: "https://books.toscrape.com/catalogue/category/books/travel_2/index.html",
    });
  });

  it("returns [] when the sidebar markup is absent", () => {
    expect(parseCategories("<html><body>no sidebar</body></html>", BASE)).toEqual([]);
  });
});

describe("parseListing (real listing fixtures)", () => {
  it("extracts 20 books and resolves the 'next' page link from the homepage", async () => {
    const { books, nextUrl } = parseListing(await fixture("homepage.html"), "All", BASE);
    expect(books).toHaveLength(20);
    expect(nextUrl).toBe("https://books.toscrape.com/catalogue/page-2.html");
  });

  it("returns well-formed records (price, rating, currency, absolute url)", async () => {
    const { books } = parseListing(await fixture("homepage.html"), "All", BASE);
    for (const b of books) {
      expect(b.title.length).toBeGreaterThan(0);
      expect(b.price).toBeGreaterThan(0);
      expect(b.currency).toBe("£");
      expect(b.rating).toBeGreaterThanOrEqual(1);
      expect(b.rating).toBeLessThanOrEqual(5);
      expect(b.url).toMatch(/^https:\/\/books\.toscrape\.com\/catalogue\//);
      expect(b.availability).toContain("In stock");
    }
  });

  it("parses the first book's exact fields", async () => {
    const { books } = parseListing(await fixture("homepage.html"), "All", BASE);
    expect(books[0]).toEqual({
      title: "A Light in the Attic",
      category: "All",
      price: 51.77,
      currency: "£",
      rating: 3,
      availability: "In stock",
      url: "https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html",
    });
  });

  it("handles a single-page category: 11 books, no 'next' link", async () => {
    const { books, nextUrl } = parseListing(await fixture("category-travel.html"), "Travel", TRAVEL_URL);
    expect(books).toHaveLength(11);
    expect(nextUrl).toBeNull();
    expect(books.every((b) => b.category === "Travel")).toBe(true);
  });

  it("decodes HTML entities in titles", async () => {
    const { books } = parseListing(await fixture("category-travel.html"), "Travel", TRAVEL_URL);
    const titles = books.map((b) => b.title);
    expect(titles).toContain("Under the Tuscan Sun");
    expect(titles).toContain("See America: A Celebration of Our National Parks & Treasured Sites");
  });
});
