import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(path.resolve(process.cwd(), "node_modules/playwright-core"));
const axeSource = await readFile(
  path.resolve(process.cwd(), "node_modules/axe-core/axe.min.js"),
  "utf8",
);

const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const artifactBase =
  "C:\\Users\\kukim\\.gemini\\antigravity\\brain\\36cfb0cc-d6eb-4e54-8c1a-efe5cfad645e";
const publicShotsDir = path.join(artifactBase, "screenshots", "after-public");
const fixtureShotsDir = path.join(artifactBase, "screenshots", "after-fixture");
const scratchDir = path.join(artifactBase, "scratch");

const VIEWPORTS = [
  { name: "320", width: 320, height: 640 },
  { name: "360", width: 360, height: 740 },
  { name: "390", width: 390, height: 844 },
  { name: "430", width: 430, height: 932 },
  { name: "768", width: 768, height: 1024 },
  { name: "1024", width: 1024, height: 900 },
  { name: "1440", width: 1440, height: 900 },
  { name: "1920", width: 1920, height: 1080 },
];

async function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 404) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server at ${url} did not respond within ${timeoutMs}ms`);
}

function startNextServer(port, extraEnv = {}) {
  const nextBin = path.resolve(process.cwd(), "node_modules/next/dist/bin/next");
  const child = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: process.cwd(),
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, ...extraEnv },
  });
  let logs = "";
  child.stdout.on("data", (d) => {
    logs += d.toString();
  });
  child.stderr.on("data", (d) => {
    logs += d.toString();
  });
  return {
    child,
    getLogs: () => logs,
    baseUrl: `http://127.0.0.1:${port}`,
  };
}

async function runAxe(page, label) {
  await page.addScriptTag({ content: axeSource });
  const results = await page.evaluate(async () => {
    return await window.axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      },
    });
  });
  const bad = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  if (bad.length > 0) {
    const summary = bad.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} nodes -> ${v.nodes[0]?.html}`).join("\n");
    assert.fail(`axe-core violations on ${label}:\n${summary}`);
  }
  assert.equal(
    results.violations.length,
    0,
    `Expected 0 axe-core violations on ${label}, got: ${results.violations.map((v) => v.id).join(", ")}`,
  );
}

async function checkNoOverflow(page, label) {
  const dims = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.ok(
    dims.scrollWidth <= dims.innerWidth,
    `Horizontal overflow on ${label}: scrollWidth=${dims.scrollWidth} > innerWidth=${dims.innerWidth}`,
  );
}

async function runPublicChecks(browser) {
  const srv = startNextServer(3101);
  try {
    await waitForServer(srv.baseUrl);
    await mkdir(publicShotsDir, { recursive: true });

    // Check public catalog isolation (no fixture data leaked)
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    await page.goto(`${srv.baseUrl}/`, { waitUntil: "networkidle" });
    await page.locator("#productos").waitFor({ state: "visible" });
    const homeText = await page.locator("body").innerText();
    assert.ok(homeText.includes("Ceto BHB"), "Public home should show Ceto BHB");
    assert.ok(!homeText.includes("Botella deportiva Ceto"), "Public home must not leak fixture products");
    assert.ok(!homeText.includes("5493510000000"), "Public home must not leak fixture WhatsApp number");

    // First viewport 390x844 must show start of #productos
    const prodRect = await page.locator("#productos").boundingBox();
    assert.ok(prodRect && prodRect.y < 844, `Expected #productos to start inside 390x844 viewport, got y=${prodRect?.y}`);

    // Brand isotipo in header/footer, panoramic hero photo, and pink curve ribbon must load cleanly
    await page.locator("footer").scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, 0));
    const brandAssets = await page.evaluate(() => {
      const headerImg = document.querySelector("header img");
      const footerImg = document.querySelector("footer img");
      const heroImgs = [...document.querySelectorAll("#inicio img")];
      const loadedHeroImg = heroImgs.some((img) => {
        const rect = img.getBoundingClientRect();
        return img.complete && img.naturalWidth > 0 && rect.width > 80 && rect.height > 80;
      });
      const ribbon = document.querySelector("#inicio svg[role='presentation']");
      return {
        headerOk: Boolean(headerImg?.complete && headerImg.naturalWidth > 0),
        footerOk: Boolean(footerImg?.complete && footerImg.naturalWidth > 0),
        heroOk: loadedHeroImg,
        ribbonOk: Boolean(ribbon),
      };
    });
    assert.ok(
      brandAssets.headerOk && brandAssets.footerOk && brandAssets.heroOk && brandAssets.ribbonOk,
      `Brand assets check failed: ${JSON.stringify(brandAssets)}`,
    );

    // Check axe on /, /productos, /productos/ceto-bhb, /carrito, and 404
    await runAxe(page, "public / (390)");
    await page.goto(`${srv.baseUrl}/productos`, { waitUntil: "networkidle" });
    await runAxe(page, "public /productos (390)");
    await page.goto(`${srv.baseUrl}/productos/ceto-bhb`, { waitUntil: "networkidle" });
    await runAxe(page, "public /productos/ceto-bhb (390)");
    await page.goto(`${srv.baseUrl}/carrito`, { waitUntil: "networkidle" });
    await runAxe(page, "public /carrito (390)");
    await page.goto(`${srv.baseUrl}/ruta-inexistente`, { waitUntil: "networkidle" });
    await runAxe(page, "public 404 (390)");
    await context.close();

    // Multi-viewport audit & screenshots for public routes
    for (const vp of VIEWPORTS) {
      const vpCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const vpPage = await vpCtx.newPage();

      await vpPage.goto(`${srv.baseUrl}/`, { waitUntil: "networkidle" });
      await checkNoOverflow(vpPage, `public / @ ${vp.name}px`);
      await vpPage.screenshot({ path: path.join(publicShotsDir, `home-${vp.name}.png`), fullPage: true });

      if (vp.name === "390" || vp.name === "1440") {
        await vpPage.goto(`${srv.baseUrl}/productos`, { waitUntil: "networkidle" });
        await checkNoOverflow(vpPage, `public /productos @ ${vp.name}px`);
        await vpPage.screenshot({ path: path.join(publicShotsDir, `catalog-${vp.name}.png`), fullPage: true });

        await vpPage.goto(`${srv.baseUrl}/carrito`, { waitUntil: "networkidle" });
        await checkNoOverflow(vpPage, `public /carrito @ ${vp.name}px`);
        await vpPage.screenshot({ path: path.join(publicShotsDir, `cart-${vp.name}.png`), fullPage: true });
      }
      await vpCtx.close();
    }
    console.log("PASS: Public storefront & 8-viewport checks");
  } catch (err) {
    console.error("Public server logs:\n", srv.getLogs());
    throw err;
  } finally {
    srv.child.kill("SIGTERM");
  }
}

async function runFixtureChecks(browser) {
  const fixturePath = path.resolve(process.cwd(), "tests/fixtures/e2e-catalog.json");
  const srv = startNextServer(3102, { CETO_E2E_FIXTURE_PATH: fixturePath });
  try {
    await waitForServer(srv.baseUrl);
    await mkdir(fixtureShotsDir, { recursive: true });

    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    // Intercept external wa.me navigation so we NEVER contact real WhatsApp
    const interceptedRequests = [];
    await context.route("https://wa.me/**", async (route) => {
      interceptedRequests.push(route.request().url());
      await route.abort();
    });

    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__openedWhatsAppUrls = [];
      window.open = (url) => {
        window.__openedWhatsAppUrls.push(String(url));
        return { closed: false, focus() {} };
      };
    });

    // 1. Empty cart -> "Ver productos"
    await page.goto(`${srv.baseUrl}/carrito`, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Ver productos" }).click();
    await page.waitForURL("**/productos");

    // 2. Repeated additions in DOM: add 1 + 1 x Ceto BHB Frasco 60 ($ 10.000) + 1 x Botella ($ 4.500)
    const cetoCard = page.locator("article", { hasText: "Ceto BHB" });
    await cetoCard.getByRole("button", { name: "Agregar al carrito" }).click();
    await cetoCard.getByRole("button", { name: "Agregar al carrito" }).click();

    const botellaCard = page.locator("article", { hasText: "Botella deportiva Ceto" });
    await botellaCard.getByRole("button", { name: "Agregar al carrito" }).click();

    // Test maxQuantity limit feedback: Plan personalizado has maxQuantity=3
    const planCardForCap = page.locator("article", { hasText: "Plan personalizado" });
    await planCardForCap.getByRole("button", { name: "Aumentar cantidad" }).click();
    await planCardForCap.getByRole("button", { name: "Aumentar cantidad" }).click();
    await planCardForCap.getByRole("button", { name: "Agregar para consultar" }).click();
    await planCardForCap.getByRole("button", { name: "Agregar para consultar" }).click();
    await planCardForCap.getByText(/ya está en el carrito con el máximo/i).waitFor({ state: "visible" });
    await runAxe(page, "fixture /productos (390)");
    await page.goto(`${srv.baseUrl}/productos/ceto-bhb`, { waitUntil: "networkidle" });
    await runAxe(page, "fixture /productos/ceto-bhb (390)");

    // Remove Plan personalizado via /carrito to test exact 2 x 10.000 + 1 x 4.500 = 24.500
    await page.goto(`${srv.baseUrl}/carrito`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Quitar Plan personalizado/i }).click();

    // Verify header badge shows 3
    await assert.doesNotReject(async () => {
      await page.getByRole("link", { name: /Carrito.*3 productos/i }).waitFor({ state: "visible" });
    });

    await page.locator("#summary-title").waitFor({ state: "visible" });
    let bodyText = await page.getByRole("main").innerText();
    assert.ok(bodyText.includes("24.500"), `Expected subtotal 24.500, got:\n${bodyText}`);

    // 4. Subtract 1 unit of Ceto BHB -> verify $ 14.500
    await page.getByRole("button", { name: /Disminuir cantidad de Ceto BHB/i }).click();
    bodyText = await page.getByRole("main").innerText();
    assert.ok(bodyText.includes("14.500"), `Expected subtotal 14.500 after decrement, got:\n${bodyText}`);

    // 5. Add second variant of Ceto BHB -> verify variants stay separate
    await page.goto(`${srv.baseUrl}/productos`, { waitUntil: "networkidle" });
    await cetoCard.getByRole("button", { name: /Pack doble 120 cápsulas/i }).click();
    await cetoCard.getByRole("button", { name: "Agregar al carrito" }).click();
    await page.goto(`${srv.baseUrl}/carrito`, { waitUntil: "networkidle" });
    bodyText = await page.getByRole("main").innerText();
    assert.ok(bodyText.includes("Frasco 60 cápsulas") && bodyText.includes("Pack doble 120 cápsulas"));

    // 6. Reload & inspect localStorage (v3, only IDs & quantities, NO prices or PII)
    await page.reload({ waitUntil: "networkidle" });
    const storedRaw = await page.evaluate(() => window.localStorage.getItem("ceto.cart"));
    assert.ok(storedRaw, "Expected ceto.cart in localStorage");
    const stored = JSON.parse(storedRaw);
    assert.equal(stored.version, 3);
    assert.equal(stored.items.length, 3);
    for (const item of stored.items) {
      assert.deepEqual(Object.keys(item).sort(), ["productId", "quantity", "variantId"]);
    }

    // Remove Pack doble to continue with clean 14.500 cart
    await page.getByRole("button", { name: /Quitar Ceto BHB \(Pack doble 120 cápsulas\)/i }).click();

    // 7. Test inquiry-only item: never treated as 0, changes CTA to "Consultar por WhatsApp"
    await page.goto(`${srv.baseUrl}/productos`, { waitUntil: "networkidle" });
    const planCard = page.locator("article", { hasText: "Plan personalizado" });
    await planCard.getByRole("button", { name: "Agregar para consultar" }).click();
    await page.goto(`${srv.baseUrl}/carrito`, { waitUntil: "networkidle" });
    bodyText = await page.getByRole("main").innerText();
    assert.ok(bodyText.includes("Subtotal parcial"), "Mixed cart must clarify partial subtotal");
    await page.getByRole("button", { name: "Consultar por WhatsApp" }).waitFor({ state: "visible" });
    await page.getByRole("button", { name: /Quitar Plan personalizado/i }).click();

    // 8. Incomplete form validation & focus management
    await page.getByRole("button", { name: "Continuar a WhatsApp" }).click();
    await page.locator("#error-name").waitFor({ state: "visible" });
    const focusedId = await page.evaluate(() => document.activeElement?.id);
    assert.equal(focusedId, "customer-name", "First invalid field should receive focus");

    // 9. Complete form with special characters -> compare preview vs decoded wa.me URL
    await page.fill("#customer-name", "Sofía Ñandú");
    await page.fill("#customer-locality", "Córdoba & Sierras");
    await page.fill("#customer-province", "Córdoba");
    await page.fill("#customer-postalCode", "5000");
    await page.fill("#customer-notes", "Entregar 100% #activo + 👋\nDespués de las 14 hs");

    const previewText = await page.locator("pre").innerText();
    assert.ok(!previewText.includes("[") && !previewText.includes("]"), "Preview must never show brackets");
    assert.ok(previewText.includes("Sofía Ñandú"));
    assert.ok(previewText.includes("14.500"));

    await page.getByRole("button", { name: "Continuar a WhatsApp" }).click();
    await page.waitForFunction(() => window.__openedWhatsAppUrls.length >= 1);
    // Double-tap immediately -> must NOT trigger a second open
    await page.getByRole("button", { name: "Continuar a WhatsApp" }).click({ force: true }).catch(() => {});

    const openedUrls = await page.evaluate(() => window.__openedWhatsAppUrls);
    assert.equal(openedUrls.length, 1, `Expected exactly 1 WhatsApp open (double-tap guard), got ${openedUrls.length}`);
    assert.ok(openedUrls[0].startsWith("https://wa.me/5493510000000?text="));
    const decoded = decodeURIComponent(openedUrls[0].split("?text=")[1]);
    assert.equal(decoded, previewText, "Decoded WhatsApp text must match live preview verbatim");
    assert.equal(interceptedRequests.length, 0, "No live HTTP request should go to wa.me");
    assert.equal(await page.getByText(/Si no se abrió WhatsApp automáticamente/i).count(), 0, "Normal open must not show blocked fallback");

    // Returning from WhatsApp -> cart remains intact, no fake confirmation
    const postText = await page.getByRole("main").innerText();
    assert.ok(!postText.includes("Pedido enviado"), "Must never show fake Pedido enviado");
    assert.ok(postText.includes("14.500"), "Cart must remain intact after opening WhatsApp");

    // Test real popup block (window.open returns null) after lock expires
    await page.waitForTimeout(1600);
    await page.evaluate(() => {
      window.open = () => null;
    });
    await page.getByRole("button", { name: "Continuar a WhatsApp" }).click();
    await page.getByText(/Si no se abrió WhatsApp automáticamente/i).waitFor({ state: "visible" });

    // 10. Clipboard failure fallback -> manual textarea appears
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: async () => { throw new Error("Denied"); } },
      });
    });
    await page.getByRole("button", { name: "Copiar pedido" }).click();
    await page.locator("#manual-copy-message").waitFor({ state: "visible" });
    const fallbackVal = await page.locator("#manual-copy-message").inputValue();
    assert.equal(fallbackVal, previewText);

    // 11. Run axe-core on populated cart & multi-product catalog
    await runAxe(page, "fixture /carrito (populated)");

    // 12. Empty cart with confirmation + Undo
    await page.getByRole("button", { name: "Vaciar carrito" }).click();
    await page.getByRole("button", { name: "Sí, vaciar" }).click();
    await page.getByRole("heading", { name: /Todavía no agregaste productos/i }).waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Deshacer" }).click();
    await page.locator("#summary-title").waitFor({ state: "visible" });

    // 13. Seeded out-of-stock & removed items -> blocks checkout, hides empty preview & copy button
    await page.evaluate(() => {
      window.localStorage.setItem(
        "ceto.cart",
        JSON.stringify({
          version: 3,
          items: [
            { productId: "ceto-bhb", variantId: "ceto-bhb-especial", quantity: 1 },
            { productId: "retired-prod", variantId: "retired-var", quantity: 1 },
          ],
        }),
      );
    });
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("alert").first().waitFor({ state: "visible" });
    assert.equal(await page.locator("pre").count(), 0, "Preview must be hidden when no active lines remain");
    assert.equal(await page.getByRole("button", { name: "Copiar pedido" }).count(), 0, "Copy button must be hidden when no active lines remain");
    await page.getByRole("link", { name: "Ver productos" }).waitFor({ state: "visible" });
    await runAxe(page, "fixture /carrito (removed & out_of_stock)");

    // 14. Corrupt localStorage -> recovers cleanly
    await page.evaluate(() => {
      window.localStorage.setItem("ceto.cart", "{corrupt-json");
    });
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText(/Recuperamos tu carrito/i).waitFor({ state: "visible" });

    // 14b. Blocked localStorage -> warns cleanly without crashing
    const blockedCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const blockedPage = await blockedCtx.newPage();
    await blockedPage.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new Error("SecurityError: blocked");
        },
      });
    });
    await blockedPage.goto(`${srv.baseUrl}/carrito`, { waitUntil: "networkidle" });
    await blockedPage.getByText(/no permite guardar el carrito automáticamente/i).waitFor({ state: "visible" });
    await blockedCtx.close();

    // 15. Capture screenshots across all 8 viewports with populated cart & multi-product home
    for (const vp of VIEWPORTS) {
      const vpCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const vpPage = await vpCtx.newPage();

      // Seed valid cart for screenshot
      await vpPage.goto(`${srv.baseUrl}/`, { waitUntil: "networkidle" });
      await checkNoOverflow(vpPage, `fixture / @ ${vp.name}px`);
      await vpPage.screenshot({ path: path.join(fixtureShotsDir, `home-${vp.name}.png`), fullPage: true });
      if (vp.name === "390" || vp.name === "1440") {
        await runAxe(vpPage, `fixture / @ ${vp.name}px`);
      }

      await vpPage.evaluate(() => {
        window.localStorage.setItem(
          "ceto.cart",
          JSON.stringify({
            version: 3,
            items: [
              { productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 2 },
              { productId: "botella-deportiva-ceto", variantId: "botella-750-rosa", quantity: 1 },
            ],
          }),
        );
      });
      await vpPage.goto(`${srv.baseUrl}/carrito`, { waitUntil: "networkidle" });
      await checkNoOverflow(vpPage, `fixture /carrito @ ${vp.name}px`);
      await vpPage.screenshot({ path: path.join(fixtureShotsDir, `cart-${vp.name}.png`), fullPage: true });
      await vpCtx.close();
    }

    // 16. Keyboard Escape & link focus on mobile dialog, reduced-motion, Tab navigation, and 200% zoom
    const a11yCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const a11yPage = await a11yCtx.newPage();
    await a11yPage.goto(`${srv.baseUrl}/`, { waitUntil: "networkidle" });
    await a11yPage.keyboard.press("Tab");
    const firstFocused = await a11yPage.evaluate(() => document.activeElement?.textContent?.trim());
    assert.ok(firstFocused?.includes("Saltar"), `Expected skip link on first Tab, got: ${firstFocused}`);
    // Advance Tab so skip-link hides and focus moves onto the menu trigger
    await a11yPage.keyboard.press("Tab");
    await a11yPage.getByRole("button", { name: "Abrir menú de navegación" }).click();
    await a11yPage.locator("dialog[open]").waitFor({ state: "visible" });
    await a11yPage.keyboard.press("Escape");
    assert.equal(await a11yPage.locator("dialog[open]").count(), 0, "Escape must close mobile menu");

    // Clicking anchor in mobile dialog must move focus to target section, not snap back to menu trigger
    await a11yPage.getByRole("button", { name: "Abrir menú de navegación" }).click();
    await a11yPage.locator("dialog[open]").getByRole("link", { name: /Cómo pedir/i }).click();
    await a11yPage.waitForTimeout(100);
    const afterLinkFocusId = await a11yPage.evaluate(() => document.activeElement?.id ?? "");
    assert.equal(afterLinkFocusId, "como-pedir", "Link navigation must move focus to target section");

    // 200% zoom simulation on 1280x720 -> 640px CSS viewport across /, /productos, /carrito
    await a11yPage.setViewportSize({ width: 640, height: 360 });
    await checkNoOverflow(a11yPage, "200% zoom / (640x360)");
    await a11yPage.goto(`${srv.baseUrl}/productos`, { waitUntil: "networkidle" });
    await checkNoOverflow(a11yPage, "200% zoom /productos (640x360)");
    await a11yPage.goto(`${srv.baseUrl}/carrito`, { waitUntil: "networkidle" });
    await checkNoOverflow(a11yPage, "200% zoom /carrito (640x360)");
    await a11yCtx.close();

    await context.close();
    console.log("PASS: Fixture E2E, WhatsApp, persistence, accessibility, and 8-viewport checks");
  } catch (err) {
    console.error("Fixture server logs:\n", srv.getLogs());
    throw err;
  } finally {
    srv.child.kill("SIGTERM");
  }
}

async function runEdgeFixtures(browser) {
  await mkdir(scratchDir, { recursive: true });
  const baseFixture = JSON.parse(
    await readFile(path.resolve(process.cwd(), "tests/fixtures/e2e-catalog.json"), "utf8"),
  );

  // A. Missing WhatsApp number fixture
  const noWaPath = path.join(scratchDir, "e2e-no-wa.json");
  await writeFile(noWaPath, JSON.stringify({ ...baseFixture, whatsappNumber: null }, null, 2));

  const srvNoWa = startNextServer(3103, { CETO_E2E_FIXTURE_PATH: noWaPath });
  try {
    await waitForServer(srvNoWa.baseUrl);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(`${srvNoWa.baseUrl}/carrito`, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      window.localStorage.setItem(
        "ceto.cart",
        JSON.stringify({ version: 3, items: [{ productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 1 }] }),
      );
    });
    await page.reload({ waitUntil: "networkidle" });
    const btnDisabled = await page.getByRole("button", { name: "Continuar a WhatsApp" }).isDisabled();
    assert.equal(btnDisabled, true, "Missing WhatsApp number must disable redirect CTA");
    await page.getByText(/Todavía no hay un número de WhatsApp comercial/i).waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Copiar pedido" }).waitFor({ state: "visible" });
    await runAxe(page, "fixture /carrito (missing_number)");
    await ctx.close();
    console.log("PASS: Missing WhatsApp number edge case");
  } finally {
    srvNoWa.child.kill("SIGTERM");
  }

  // C. End-to-end live price change before leaving to WhatsApp
  const priceChangePath = path.join(scratchDir, "e2e-price-change.json");
  await writeFile(priceChangePath, JSON.stringify(baseFixture, null, 2));
  const srvPrice = startNextServer(3105, { CETO_E2E_FIXTURE_PATH: priceChangePath });
  try {
    await waitForServer(srvPrice.baseUrl);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.__openedWhatsAppUrls = [];
      window.open = (url) => {
        window.__openedWhatsAppUrls.push(String(url));
        return { opener: null };
      };
    });
    await page.goto(`${srvPrice.baseUrl}/carrito`, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      window.localStorage.setItem(
        "ceto.cart",
        JSON.stringify({ version: 3, items: [{ productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 1 }] }),
      );
    });
    await page.reload({ waitUntil: "networkidle" });
    await page.fill("#customer-name", "Sofía Pérez");
    await page.fill("#customer-locality", "Córdoba");
    await page.fill("#customer-province", "Córdoba");

    // Mutate catalog price on server from 10.000 -> 12.000 before user clicks Continuar a WhatsApp
    const updatedFixture = structuredClone(baseFixture);
    updatedFixture.products[0].variants[0].priceMinor = 1200000;
    await writeFile(priceChangePath, JSON.stringify(updatedFixture, null, 2));

    await page.getByRole("button", { name: "Continuar a WhatsApp" }).click();
    await page.getByText(/cambió de \$\s*10\.000 a \$\s*12\.000/i).first().waitFor({ state: "visible" });
    assert.equal(
      (await page.evaluate(() => window.__openedWhatsAppUrls)).length,
      0,
      "Price change detected before leaving must pause and warn user before opening WhatsApp",
    );

    // Second click confirms updated $ 12.000 price and opens WhatsApp
    await page.getByRole("button", { name: "Continuar a WhatsApp" }).click();
    await page.waitForFunction(() => window.__openedWhatsAppUrls.length >= 1);
    const urls = await page.evaluate(() => window.__openedWhatsAppUrls);
    assert.equal(urls.length, 1);
    assert.ok(decodeURIComponent(urls[0]).includes("12.000"));
    await ctx.close();
    console.log("PASS: Live price-change re-verification before WhatsApp");
  } finally {
    srvPrice.child.kill("SIGTERM");
  }

  // B. Too-long message fixture
  const longProducts = Array.from({ length: 16 }, (_, idx) => ({
    id: `long-prod-${idx}`,
    slug: `long-prod-${idx}`,
    name: `Producto largo número ${idx + 1} para prueba de extensión`,
    subtitle: "Suplemento",
    presentation: "Frasco edición extendida de 60 cápsulas con etiqueta completa",
    description: "Producto de prueba para validar mensajes extensos.",
    image: null,
    ingredients: null,
    usage: null,
    notice: null,
    variants: [
      {
        id: `var-${idx}`,
        name: "Presentación estándar extendida",
        presentation: "Frasco 60 cápsulas",
        priceMinor: 1000000,
        commercialStatus: "available",
        maxQuantity: 5,
      },
    ],
  }));
  const longPath = path.join(scratchDir, "e2e-long.json");
  await writeFile(
    longPath,
    JSON.stringify({ ...baseFixture, products: longProducts }, null, 2),
  );

  const srvLong = startNextServer(3104, { CETO_E2E_FIXTURE_PATH: longPath });
  try {
    await waitForServer(srvLong.baseUrl);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(`${srvLong.baseUrl}/carrito`, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      const items = Array.from({ length: 16 }, (_, idx) => ({
        productId: `long-prod-${idx}`,
        variantId: `var-${idx}`,
        quantity: 2,
      }));
      window.localStorage.setItem("ceto.cart", JSON.stringify({ version: 3, items }));
    });
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText(/muy extenso para abrirse con el texto precargado/i).waitFor({ state: "visible" });
    const chatLinkHref = await page.getByRole("link", { name: "Abrir chat" }).getAttribute("href");
    assert.equal(chatLinkHref, "https://wa.me/5493510000000", "Abrir chat fallback must have no ?text=");
    const preview = await page.locator("pre").innerText();
    assert.ok(preview.includes("Producto largo número 16"), "Long message must never drop lines");
    await runAxe(page, "fixture /carrito (too_long)");
    await ctx.close();
    console.log("PASS: Long WhatsApp message fallback edge case");
  } finally {
    srvLong.child.kill("SIGTERM");
  }
}

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu"],
});

try {
  await runPublicChecks(browser);
  await runFixtureChecks(browser);
  await runEdgeFixtures(browser);
  console.log("ALL E2E & VISUAL CHECKS PASSED");
} finally {
  await browser.close();
}
