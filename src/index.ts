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

const log = (message: string) => console.log(`[TestMu AI SmartUI] ${message}`);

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
  return found.sort();
}

/** Opens each page of `baseUrl` on a cloud browser and sends a full-page screenshot to SmartUI. */
async function captureScreenshots(baseUrl: string, paths: string[], baseline: boolean) {
  const { username, accessKey, project } = settings();
  const capabilities = {
    browserName: "Chrome",
    browserVersion: "latest",
    "LT:Options": {
      platform: "Windows 11",
      build: project,
      name: baseline ? "Netlify SmartUI baseline (before deploy)" : "Netlify SmartUI comparison (after deploy)",
      user: username,
      accessKey,
      network: true,
      video: true,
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

  const pages = extractPagesFromHTMLFiles(constants.PUBLISH_DIR);
  if (pages.length === 0) {
    log(`No HTML pages found in ${constants.PUBLISH_DIR}. Nothing to capture.`);
    return;
  }
  log(`Found ${pages.length} pages: ${pages.join(", ")}`);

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

  const pages = extractPagesFromHTMLFiles(constants.PUBLISH_DIR);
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
