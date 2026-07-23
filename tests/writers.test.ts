import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { toCsv, toJson } from "../src/scrape";
import { makeBooks } from "./helpers";
import type { Book } from "../src/types";

const HEADER = "title,category,price,currency,rating,availability,url";

const tricky: Book[] = [
  { title: "Plain Title", category: "Fiction", price: 9.99, currency: "£", rating: 4, availability: "In stock", url: "https://x/1" },
  { title: "Comma, Title", category: "Fiction", price: 5, currency: "£", rating: 3, availability: "In stock", url: "https://x/2" },
  { title: 'Quote "Q" Title', category: "Sci, Fi", price: 12.5, currency: "£", rating: 5, availability: "In stock", url: "https://x/3" },
  { title: "Line\nBreak", category: "Fiction", price: 7, currency: "£", rating: 2, availability: "Only 1 left", url: "https://x/4" },
];

let tmp: string;
beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "scraper-writers-"));
});
afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe("toCsv", () => {
  it("emits the fixed header row first", () => {
    expect(toCsv(makeBooks(3)).split("\n")[0]).toBe(HEADER);
  });

  it("writes one row per book plus the header, with a trailing newline", () => {
    const csv = toCsv(makeBooks(10));
    expect(csv.endsWith("\n")).toBe(true);
    expect(csv.trimEnd().split("\n")).toHaveLength(11); // 10 rows + header
  });

  it("leaves clean fields unquoted", () => {
    expect(toCsv([tricky[0]])).toContain("Plain Title,Fiction,9.99,£,4,In stock,https://x/1");
  });

  it("quotes fields containing a comma", () => {
    const csv = toCsv([tricky[1]]);
    expect(csv).toContain('"Comma, Title"');
  });

  it("escapes embedded double-quotes by doubling them", () => {
    const csv = toCsv([tricky[2]]);
    expect(csv).toContain('"Quote ""Q"" Title"');
    expect(csv).toContain('"Sci, Fi"');
  });

  it("quotes fields containing a newline (keeps the row intact)", () => {
    expect(toCsv([tricky[3]])).toContain('"Line\nBreak"');
  });

  it("round-trips through a temp file on disk", async () => {
    const file = path.join(tmp, "books.csv");
    await fs.writeFile(file, toCsv(makeBooks(5)));
    const lines = (await fs.readFile(file, "utf8")).trimEnd().split("\n");
    expect(lines[0]).toBe(HEADER);
    expect(lines).toHaveLength(6);
  });
});

describe("toJson", () => {
  it("serialises to a value that parses back to the original books", () => {
    const books = makeBooks(20);
    expect(JSON.parse(toJson(books))).toEqual(books);
  });

  it("pretty-prints with two-space indentation", () => {
    const json = toJson(makeBooks(1));
    expect(json).toContain("\n  {"); // array element: one 2-space level
    expect(json).toContain('\n    "title":'); // object key: two 2-space levels
  });

  it("round-trips through a temp file on disk", async () => {
    const books = makeBooks(12);
    const file = path.join(tmp, "books.json");
    await fs.writeFile(file, toJson(books));
    const back = JSON.parse(await fs.readFile(file, "utf8"));
    expect(back).toEqual(books);
    expect(back).toHaveLength(12);
  });
});
