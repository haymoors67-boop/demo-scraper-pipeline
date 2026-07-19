import { pathToFileURL } from "node:url";
import { config } from "./config";
import { logger } from "./logger";

/**
 * Render an HTML file to a full-page PNG using headless Chromium.
 * Best-effort: returns false (and logs) if Playwright/browsers are unavailable,
 * so callers never crash on a missing browser.
 */
export async function screenshotHtml(htmlPath: string, pngPath: string): Promise<boolean> {
  try {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1120, height: 900 } });
      await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
      await page.screenshot({ path: pngPath, fullPage: true });
      logger.info("screenshot_ok", { png: pngPath });
      return true;
    } finally {
      await browser.close();
    }
  } catch (err) {
    logger.warn("screenshot_skipped", { reason: String(err), png: pngPath });
    return false;
  }
}

// Run directly (`npm run screenshot`) to (re)snap the existing report.
const invokedDirectly = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  screenshotHtml(config.paths.reportHtml, config.paths.reportPng).then((ok) => {
    if (!ok) process.exitCode = 1;
  });
}
