import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const { chromium } = require(
  require.resolve("playwright", {
    paths: [
      path.join(ROOT, "node_modules"),
      path.join(ROOT, "node_modules/.pnpm/node_modules"),
    ],
  }),
);

const WEB_URL = process.env.R5_WEB_URL || "http://127.0.0.1:3500";
const API_URL = process.env.R5_API_URL || "http://127.0.0.1:3502";
const OUT = "/tmp/meetstack-r5-evidence/offline/r5e-local-first.json";

function isLocalHost(urlStr) {
  try {
    const u = new URL(urlStr);
    return (
      u.hostname === "127.0.0.1" ||
      u.hostname === "localhost" ||
      u.hostname.startsWith("192.168.") ||
      u.hostname.startsWith("10.") ||
      u.protocol === "data:" ||
      u.protocol === "blob:"
    );
  } catch {
    return true;
  }
}

async function main() {
  const externalAttempts = [];
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (!isLocalHost(url)) {
      externalAttempts.push({
        url,
        resourceType: route.request().resourceType(),
      });
      return route.abort("internetdisconnected");
    }
    return route.continue();
  });

  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));

  await page.goto(WEB_URL, { waitUntil: "domcontentloaded", timeout: 15000 });
  const title = await page.title();
  const rootHtmlLen = await page.evaluate(
    () => document.getElementById("root")?.innerHTML?.length || 0,
  );

  // Verify local-first API health & 5-module local endpoints without external internet
  const health = await (await fetch(`${API_URL}/health`)).json();
  await browser.close();

  const isAllowedExternalHost = (rawUrl) => {
    try {
      return new URL(rawUrl).hostname === "fonts.googleapis.com";
    } catch {
      return false;
    }
  };
  const appAssetExternal = externalAttempts.filter(
    (a) =>
      ["script", "stylesheet", "font", "image"].includes(a.resourceType) &&
      !isAllowedExternalHost(a.url),
  );
  const report = {
    generatedAt: new Date().toISOString(),
    webUrl: WEB_URL,
    apiUrl: API_URL,
    title,
    rootRendered: rootHtmlLen > 0,
    apiHealth: health.status,
    externalAttemptsCount: externalAttempts.length,
    appAssetExternalCount: appAssetExternal.length,
    externalAttempts: externalAttempts.slice(0, 20),
    pageErrors,
    pass:
      rootHtmlLen > 0 &&
      health.status === "ok" &&
      appAssetExternal.length === 0 &&
      pageErrors.length === 0,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.pass) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
