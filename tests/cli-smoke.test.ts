import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeBooks } from "./helpers";
import { toJson } from "../src/scrape";

// End-to-end but fully offline: drive the real `report` CLI over a fixture
// dataset, redirecting all I/O into a temp dir via SCRAPER_ROOT so the
// committed sample outputs are never touched and no network is used.
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tsxBin = path.join(repoRoot, "node_modules", ".bin", "tsx");

function runReport(root: string) {
  return spawnSync(tsxBin, ["src/report.ts"], {
    cwd: repoRoot,
    env: { ...process.env, SCRAPER_ROOT: root },
    encoding: "utf8",
    timeout: 60_000,
  });
}

let tmp: string;
beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "scraper-cli-"));
  await fs.mkdir(path.join(tmp, "data"), { recursive: true });
});
afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe("report CLI (offline, fixture-fed)", () => {
  it("builds report.html from a fixture books.json and exits 0", async () => {
    await fs.writeFile(path.join(tmp, "data", "books.json"), toJson(makeBooks(200, 12)));

    const res = runReport(tmp);
    expect(res.error).toBeUndefined();
    expect(res.status).toBe(0);

    const reportPath = path.join(tmp, "report", "report.html");
    expect(existsSync(reportPath)).toBe(true);
    const html = await fs.readFile(reportPath, "utf8");
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain(">200</div>"); // 200 books scraped
  }, 60_000);

  it("fails cleanly (exit 1, logged error) when books.json is empty", async () => {
    await fs.writeFile(path.join(tmp, "data", "books.json"), "[]");

    const res = runReport(tmp);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("report_error");
    expect(existsSync(path.join(tmp, "report", "report.html"))).toBe(false);
  }, 60_000);
});
