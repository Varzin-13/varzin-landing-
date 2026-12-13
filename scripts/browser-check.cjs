const { chromium } = require("@playwright/test");
const { default: AxeBuilder } = require("@axe-core/playwright");
const fs = require("node:fs");
(async () => {
  const browser = await chromium.launch({ headless: true });
  const results = [];
  fs.mkdirSync("test-results", { recursive: true });
  const defaultRoutes = [
    "/",
    "/atlas.html",
    "/field-index.html",
    "/all-dois.html",
    "/multi-track-computational-audit.html",
    "/finite-affine-systems.html",
    "/ai-structure-auditing.html",
    "/feedback.html",
    "/researcher.html",
    "/privacy.html",
    "/fa/",
    "/gate-zero.html",
    "/fa/gate-zero.html",
    "/luxvar-birth-intro.html",
    "/luxvar-scale-map.html",
    "/cognitive-captcha.html",
    "/vpe001-protocol.html",
    "/vpe001a-status.html",
    "/vpe001a-core30-history.html",
    "/research-position.html",
    "/luxvar-preprint.html",
    "/citation.html",
    "/historical-2025-audit.html",
    "/cyclical-resonance-report.html",
    "/master-report-v3.html",
    "/paper/",
    "/homepage-before-redesign.html",
    "/404.html",
  ];
  const publicationRoutes = JSON.parse(fs.readFileSync("research-outputs.json", "utf8")).records.map((r) => new URL(r.varzinRecordUrl).pathname);
  const routes = process.env.ROUTES ? process.env.ROUTES.split(",") : [...defaultRoutes, ...publicationRoutes];
  await Promise.all([375, 768, 1024, 1440].map(async (width) => {
    const context = await browser.newContext({
      viewport: { width, height: 1000 },
      reducedMotion: "reduce",
    });
    await context.route("**/*", async (requestRoute) => {
      const url = new URL(requestRoute.request().url());
      if (["127.0.0.1", "localhost"].includes(url.hostname)) await requestRoute.continue();
      else await requestRoute.abort();
    });
    const page = await context.newPage();
    for (const route of routes) {
      const errors = [];
      page.removeAllListeners("pageerror");
      page.on("pageerror", (e) => errors.push(e.message));
      const response = await page.goto("http://127.0.0.1:4173" + route, {
        waitUntil: "domcontentloaded",
      });
      if (!response || response.status() >= 400) throw Error(`HTTP ${response ? response.status() : "no-response"} for ${route}`);
      await page.waitForLoadState("load");
      await page.evaluate(async () => {
        if (document.fonts?.ready) await document.fonts.ready;
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
      });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      const hiddenContent = await page.locator('.vr-reveal-ready').evaluateAll(elements =>
        elements.filter(e => Number(getComputedStyle(e).opacity) < 0.99).map(e => e.tagName + '.' + e.className)
      );
      if (hiddenContent.length) errors.push(`Content hidden with reduced motion: ${hiddenContent.join(', ')}`);
      const offenders = overflow
        ? await page.evaluate(() =>
            [...document.querySelectorAll("body *")]
              .filter((e) => {
                const rect = e.getBoundingClientRect();
                return rect.width > 0 && (rect.right > innerWidth || rect.left < 0);
              })
              .slice(0, 12)
              .map((e) => ({element: e.tagName + "." + e.className, left: e.getBoundingClientRect().left, right: e.getBoundingClientRect().right, scrollWidth: e.scrollWidth, clientWidth: e.clientWidth})),
          )
        : [];
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      results.push({
        width,
        route,
        overflow,
        offenders,
        errors,
        violations: axe.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            summary: n.failureSummary,
          })),
        })),
      });
      fs.writeFileSync("test-results/browser-progress.json", JSON.stringify(results, null, 2));
      if (overflow) {
        const geometry = await page.evaluate(() => ({viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth, visibleOverflow: [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().width > 0 && e.scrollWidth > e.clientWidth && getComputedStyle(e).overflowX === 'visible').map(e => ({element: e.tagName + '.' + e.className, right: e.getBoundingClientRect().right, left: e.getBoundingClientRect().left, scrollWidth: e.scrollWidth, clientWidth: e.clientWidth, text: e.textContent.slice(0, 100)})).slice(0, 20)}));
        fs.writeFileSync(`test-results/overflow-${route.replaceAll('/', '_')}-${width}.json`, JSON.stringify(geometry, null, 2));
        await page.screenshot({path: `test-results/overflow-${route.replaceAll('/', '_')}-${width}.png`, fullPage: true});
      }
      if ([375, 1440].includes(width) && ["/vpe001a-status.html", "/vpe001a-core30-history.html", "/research-position.html", "/luxvar-preprint.html", "/citation.html", "/field-index.html"].includes(route)) {
        await page.screenshot({path: `test-results/${route.slice(1, -5)}-${width}.png`});
      }
      if (route === "/") {
        await page.screenshot({
          path: `test-results/home-${width}.png`,
          fullPage: true,
        });
        if (width === 375 || width === 768) {
          await page.locator(".vr-mobile summary").click();
          if (!(await page.locator(".vr-mobile nav").isVisible()))
            throw Error("Mobile menu not visible");
          await page.keyboard.press("Escape");
          if ((await page.locator(".vr-mobile").getAttribute("open")) !== null)
            throw Error("Escape failed");
        }
      }
    }
    await context.close();
  }));
  const page = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 375, height: 900 },
  });
  await page.goto("http://127.0.0.1:4173/");
  await page.locator(".vr-mobile summary").click();
  if (!(await page.locator(".vr-mobile nav").isVisible()))
    throw Error("No-JS menu failed");
  await page.close();
  const redirectContext = await browser.newContext({ viewport: { width: 1024, height: 900 } });
  const redirectPage = await redirectContext.newPage();
  await redirectPage.goto("http://127.0.0.1:4173/en/", { waitUntil: "domcontentloaded" });
  await redirectPage.waitForURL("http://127.0.0.1:4173/", { timeout: 5000 }).catch(() => {});
  if (new URL(redirectPage.url()).pathname !== "/") throw Error("Legacy /en/ redirect failed");
  await redirectPage.goto("http://127.0.0.1:4173/greek-papers-index.html", { waitUntil: "domcontentloaded" });
  await redirectPage.waitForURL("http://127.0.0.1:4173/all-dois.html", { timeout: 5000 }).catch(() => {});
  if (new URL(redirectPage.url()).pathname !== "/all-dois.html") throw Error("Legacy publication redirect failed");
  await redirectContext.close();

  // Consent gate: GA4 must make no Google Analytics request before opt-in.
  const analyticsContext = await browser.newContext({ viewport: { width: 1024, height: 900 } });
  const analyticsPage = await analyticsContext.newPage();
  const analyticsRequests = [];
  analyticsPage.on("request", (request) => {
    const host = new URL(request.url()).hostname;
    if (host.includes("googletagmanager.com") || host.includes("google-analytics.com")) analyticsRequests.push(request.url());
  });
  await analyticsContext.route("**/*", async (requestRoute) => {
    const url = new URL(requestRoute.request().url());
    if (["127.0.0.1", "localhost"].includes(url.hostname)) await requestRoute.continue();
    else await requestRoute.abort();
  });
  await analyticsPage.goto("http://127.0.0.1:4173/", { waitUntil: "load" });
  await analyticsPage.waitForTimeout(150);
  if (analyticsRequests.length) throw Error("GA4 requested before consent");
  if (!(await analyticsPage.locator(".vr-consent").isVisible())) throw Error("Analytics consent panel missing");
  await analyticsPage.locator('[data-consent="accept"]').click();
  await analyticsPage.waitForFunction(() => localStorage.getItem("varzin-analytics-consent") === "granted");
  await analyticsPage.waitForTimeout(250);
  if (!analyticsRequests.some((url) => url.includes("googletagmanager.com/gtag/js"))) throw Error("GA4 did not request after consent");
  await analyticsContext.close();

  const declineContext = await browser.newContext({ viewport: { width: 1024, height: 900 } });
  const declinePage = await declineContext.newPage();
  const declineRequests = [];
  declinePage.on("request", (request) => {
    const host = new URL(request.url()).hostname;
    if (host.includes("googletagmanager.com") || host.includes("google-analytics.com")) declineRequests.push(request.url());
  });
  await declineContext.route("**/*", async (requestRoute) => {
    const url = new URL(requestRoute.request().url());
    if (["127.0.0.1", "localhost"].includes(url.hostname)) await requestRoute.continue();
    else await requestRoute.abort();
  });
  await declinePage.goto("http://127.0.0.1:4173/", { waitUntil: "load" });
  await declinePage.locator('[data-consent="decline"]').click();
  await declinePage.waitForFunction(() => localStorage.getItem("varzin-analytics-consent") === "denied");
  await declinePage.waitForTimeout(150);
  if (declineRequests.length) throw Error("GA4 requested after decline");
  await declineContext.close();

  fs.writeFileSync(
    "test-results/browser.json",
    JSON.stringify(results, null, 2),
  );
  console.log(
    JSON.stringify(
      results.map((r) => ({
        width: r.width,
        route: r.route,
        overflow: r.overflow,
        offenders: r.offenders,
        errors: r.errors,
        violations: r.violations.map((v) => v.id),
      })),
      null,
      2,
    ),
  );
  await browser.close();
  process.exitCode = results.some(
    (r) => r.overflow || r.errors.length || r.violations.length,
  )
    ? 1
    : 0;
})();
