// Documentation: https://developers.netlify.com/sdk/
import { NetlifyExtension } from "@netlify/sdk";
import fs from "node:fs";
import path from "node:path";
import { load } from "cheerio";
import { chromium } from "playwright-core";

const extension = new NetlifyExtension();

// SDK v2+ runs build event handlers on every site in the team, so skip
// sites where the extension has not been configured.
const isConfigured = () =>
  Boolean(process.env["LAMBDATEST_USERNAME"] && process.env["LAMBDATEST_ACCESS_KEY"]);

type SiteData = { url?: string; deploy_url?: string };

async function getSiteData(siteId: string, apiToken: string): Promise<SiteData> {
  const response = await fetch(`https://api.netlify.com/api/v1/sites/${siteId}`, {
    headers: { Authorization: `Bearer ${apiToken}` },
  });
  if (!response.ok) {
    throw new Error(`Netlify API returned ${response.status}`);
  }
  return (await response.json()) as SiteData;
}

extension.addBuildEventHandler("onPreBuild", async ({ constants }) => {
  if (!isConfigured()) {
    return;
  }
  console.log(`The constants for preBuild are: ${JSON.stringify(constants)}`);

  try {
    const siteData = await getSiteData(constants.SITE_ID, constants.NETLIFY_API_TOKEN ?? "");

    if (siteData.url) {
      const pages = await extractPagesFromHTMLFiles(constants.PUBLISH_DIR);
      console.log("List of generated pages:", pages);

      if (pages.length > 0) {
        const capabilities = {
          browserName: "Chrome", // Browsers allowed: `Chrome`, `MicrosoftEdge`, `pw-chromium`, `pw-firefox` and `pw-webkit`
          browserVersion: "latest",
          "LT:Options": {
            platform: "Windows 11",
            smartUIBaseline: true,
            build: process.env["LAMBDATEST_PROJECT_ID"],
            name: "Netlify SmartUI Pre-Deployment Test",
            user: process.env["LAMBDATEST_USERNAME"],
            accessKey: process.env["LAMBDATEST_ACCESS_KEY"],
            network: true,
            video: true,
            console: true,
            smartUIProjectName: process.env["LAMBDATEST_PROJECT_ID"],
          },
        };

        const browser = await chromium.connect(
          `wss://cdp.lambdatest.com/playwright?capabilities=${encodeURIComponent(JSON.stringify(capabilities))}`,
        );

        for (const generatedPage of pages) {
          const fullURL = siteData.url + generatedPage;
          const page = await browser.newPage();
          await page.goto(fullURL);
          await page.evaluate(
            (_) => {},
            `lambdatest_action: ${JSON.stringify({ action: "smartui.takeScreenshot", arguments: { fullPage: true, screenshotName: generatedPage } })}`,
          );
          console.log(`Captured a screenshot of ${fullURL} and sent it to LambdaTest Smart UI.`);
        }
        await browser.close();
      }
    } else {
      console.error("No deploy_url found in siteData.");
    }
  } catch (error) {
    console.error("Error fetching site data:", error);
  }
});

extension.addBuildEventHandler("onPostBuild", async ({ constants }) => {
  if (!isConfigured()) {
    return;
  }
  console.log(`The constants are: ${JSON.stringify(constants)}`);

  try {
    const siteData = await getSiteData(constants.SITE_ID, constants.NETLIFY_API_TOKEN ?? "");

    if (siteData.deploy_url) {
      const pages = await extractPagesFromHTMLFiles(constants.PUBLISH_DIR);
      console.log("List of generated pages:", pages);

      if (pages.length > 0) {
        const capabilities = {
          browserName: "Chrome", // Browsers allowed: `Chrome`, `MicrosoftEdge`, `pw-chromium`, `pw-firefox` and `pw-webkit`
          browserVersion: "latest",
          "LT:Options": {
            platform: "Windows 11",
            build: process.env["LAMBDATEST_PROJECT_ID"],
            name: "Netlify SmartUI Post-Deployment Test",
            user: process.env["LAMBDATEST_USERNAME"],
            accessKey: process.env["LAMBDATEST_ACCESS_KEY"],
            network: true,
            video: true,
            console: true,
            smartUIProjectName: process.env["LAMBDATEST_PROJECT_ID"],
          },
        };

        const browser = await chromium.connect(
          `wss://cdp.lambdatest.com/playwright?capabilities=${encodeURIComponent(JSON.stringify(capabilities))}`,
        );

        for (const generatedPage of pages) {
          const fullURL = siteData.deploy_url + generatedPage;
          const page = await browser.newPage();
          await page.goto(fullURL);
          await page.evaluate(
            (_) => {},
            `lambdatest_action: ${JSON.stringify({ action: "smartui.takeScreenshot", arguments: { fullPage: true, screenshotName: generatedPage } })}`,
          );
          console.log(`Captured a screenshot of ${fullURL} and sent it to LambdaTest Smart UI.`);
        }
        await browser.close();
      }
    } else {
      console.error("No deploy_url found in siteData.");
    }
  } catch (error) {
    console.error("Error fetching site data:", error);
  }
});

async function extractPagesFromHTMLFiles(buildOutputDir: string): Promise<string[]> {
  const pages: string[] = [];

  function processDirectory(directoryPath: string, parentFolderName = "") {
    for (const item of fs.readdirSync(directoryPath)) {
      const itemPath = path.join(directoryPath, item);
      if (fs.statSync(itemPath).isDirectory()) {
        processDirectory(itemPath, parentFolderName ? `${parentFolderName}/${item}` : `/${item}`);
      } else if (item.endsWith(".html")) {
        const $ = load(fs.readFileSync(itemPath, "utf-8"));
        const pageURL =
          $('meta[property="og:url"]').attr("content") || $('link[rel="canonical"]').attr("href") || item;
        pages.push(parentFolderName ? `${parentFolderName}/${pageURL}` : `/${pageURL}`);
      }
    }
  }

  processDirectory(buildOutputDir);
  return pages;
}

export { extension, extractPagesFromHTMLFiles };
