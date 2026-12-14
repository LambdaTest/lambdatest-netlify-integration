// Documentation: https://developers.netlify.com/sdk/
import { NetlifyExtension } from "@netlify/sdk";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const extension = new NetlifyExtension();

// Netlify runs build event handlers on every site in the team, so skip sites
// where the extension has not been configured.
const settings = () => ({
  username: process.env["LAMBDATEST_USERNAME"] ?? "",
  accessKey: process.env["LAMBDATEST_ACCESS_KEY"] ?? "",
  project: process.env["LAMBDATEST_PROJECT_ID"] ?? "",
});
const isConfigured = () => {
  const { username, accessKey, project } = settings();
  return Boolean(username && accessKey && project);
};

const log = (message: string) => console.log(`[TestMu AI] ${message}`);

/**
 * Lists the HTML pages in the publish directory as URL paths:
 * index.html -> "/", about/index.html -> "/about/", blog/post.html -> "/blog/post.html".
 * The 404 page is skipped.
 */
function extractPagesFromHTMLFiles(publishDir: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith(".")) walk(full);
      } else if (entry.name.endsWith(".html") && entry.name !== "404.html") {
        const relative = path.relative(publishDir, full).split(path.sep).join("/");
        found.push("/" + relative.replace(/(^|\/)index\.html$/, "$1"));
      }
    }
  };
  if (fs.existsSync(publishDir)) walk(publishDir);
  // Shallow pages first (home page, top-level sections), then alphabetical, so
  // the page cap keeps the most important pages.
  const depth = (p: string) => p.split("/").filter(Boolean).length;
  return found.sort((a, b) => depth(a) - depth(b) || a.localeCompare(b));
}

const DEFAULT_MAX_PAGES = 50;

/** Page cap per run, from LAMBDATEST_MAX_PAGES. Keeps large sites from slowing every build. */
const maxPages = () => {
  const value = Number.parseInt(process.env["LAMBDATEST_MAX_PAGES"] ?? "", 10);
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_MAX_PAGES;
};

/** The pages to capture: the same list for the baseline and the comparison. */
function selectPages(publishDir: string, report: boolean): string[] {
  const all = extractPagesFromHTMLFiles(publishDir);
  const limit = maxPages();
  const selected = all.slice(0, limit);
  if (report && all.length > limit) {
    const skipped = all.slice(limit);
    const shown = skipped.slice(0, 20).join(", ");
    const more = skipped.length > 20 ? ` and ${skipped.length - 20} more` : "";
    log(
      `Capturing ${limit} of ${all.length} pages. Set LAMBDATEST_MAX_PAGES to change the limit. ` +
        `Skipped: ${shown}${more}`,
    );
  }
  return selected;
}

/** One SmartUI build name per run, so the baseline and comparison runs aren't grouped together. */
const buildName = (baseline: boolean) => {
  const deploy = process.env["DEPLOY_ID"] ?? new Date().toISOString();
  const context = process.env["CONTEXT"] ?? "build";
  return `Netlify ${context} ${deploy} ${baseline ? "baseline" : "comparison"}`;
};

/** Opens each page of `baseUrl` on a cloud browser and sends a full-page screenshot to SmartUI. */
async function captureScreenshots(baseUrl: string, paths: string[], baseline: boolean) {
  const { username, accessKey, project } = settings();
  const capabilities = {
    browserName: "Chrome",
    browserVersion: "latest",
    "LT:Options": {
      platform: "Windows 11",
      build: buildName(baseline),
      name: baseline ? "Netlify SmartUI baseline (before deploy)" : "Netlify SmartUI comparison (after deploy)",
      user: username,
      accessKey,
      network: true,
      // Video recording would slow every build down. Screenshots are what SmartUI compares.
      video: false,
      console: true,
      smartUIProjectName: project,
      ...(baseline ? { smartUIBaseline: true } : {}),
    },
  };

  const browser = await chromium.connect(
    `wss://cdp.lambdatest.com/playwright?capabilities=${encodeURIComponent(JSON.stringify(capabilities))}`,
  );
  let captured = 0;
  try {
    for (const pagePath of paths) {
      const url = new URL(pagePath, baseUrl).toString();
      const page = await browser.newPage();
      try {
        const response = await page.goto(url, { waitUntil: "load" });
        if (!response || !response.ok()) {
          // Expected in the baseline for pages that are new in this deploy.
          log(`Skipped ${url} (HTTP ${response?.status() ?? "no response"}).`);
          continue;
        }
        await page.evaluate(
          (_) => {},
          `lambdatest_action: ${JSON.stringify({
            action: "smartui.takeScreenshot",
            arguments: { fullPage: true, screenshotName: pagePath },
          })}`,
        );
        captured++;
      } catch (error) {
        log(`Could not capture ${url}: ${error instanceof Error ? error.message : String(error)}`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  log(`Sent ${captured} of ${paths.length} screenshots to SmartUI project "${project}".`);
}

// Before the deploy: the site's main URL still serves the previous deploy, so
// screenshot it as the SmartUI baseline.
extension.addBuildEventHandler("onPostBuild", async ({ constants }) => {
  if (!isConfigured()) return;

  const pages = selectPages(constants.PUBLISH_DIR, true);
  if (pages.length === 0) {
    log(`No HTML pages found in ${constants.PUBLISH_DIR}. Nothing to capture.`);
    return;
  }
  log(`Pages to capture: ${pages.join(", ")}`);

  const liveUrl = process.env["URL"];
  if (!liveUrl) {
    log("The site has no URL yet, so there is no baseline to capture.");
    return;
  }
  try {
    await captureScreenshots(liveUrl, pages, true);
  } catch (error) {
    // Never fail the user's build because of screenshots.
    log(`Baseline capture failed: ${error instanceof Error ? error.message : String(error)}`);
  }
});

// After the deploy: screenshot the same pages on this deploy's own URL, and
// SmartUI compares them with the baseline.
extension.addBuildEventHandler("onSuccess", async ({ constants }) => {
  if (!isConfigured()) return;

  const pages = selectPages(constants.PUBLISH_DIR, false);
  if (pages.length === 0) return;

  const deployUrl = process.env["DEPLOY_URL"];
  if (!deployUrl) {
    log("DEPLOY_URL is not set, so the new deploy cannot be captured.");
    return;
  }
  try {
    await captureScreenshots(deployUrl, pages, false);
  } catch (error) {
    log(`Comparison capture failed: ${error instanceof Error ? error.message : String(error)}`);
  }
});

export { extension, extractPagesFromHTMLFiles };
