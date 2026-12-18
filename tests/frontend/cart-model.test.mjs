import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

async function transpileTypeScript(path, imports = {}) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const { outputText: originalOutput, diagnostics } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    reportDiagnostics: true,
  });
  assert.equal(diagnostics?.length ?? 0, 0, `${path} should transpile without diagnostics.`);
  const outputText = Object.entries(imports).reduce(
    (sourceText, [specifier, replacement]) => sourceText.replaceAll(`from "${specifier}"`, `from "${replacement}"`),
    originalOutput,
  );
  return `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
}

const arsUrl = await transpileTypeScript("../../src/shared/format/ars.ts");
const cartModelUrl = await transpileTypeScript("../../src/shared/cart/cart-model.ts");
const cart = await import(cartModelUrl);
const storageUrl = await transpileTypeScript("../../src/shared/cart/cart-storage.ts", {
  "./cart-model": cartModelUrl,
});
const storage = await import(storageUrl);
const reconcileUrl = await transpileTypeScript("../../src/shared/cart/cart-reconcile.ts", {
  "@/shared/format/ars": arsUrl,
  "./cart-model": cartModelUrl,
});
const reconcile = await import(reconcileUrl);

const fixtureRaw = await readFile(new URL("../fixtures/e2e-catalog.json", import.meta.url), "utf8");
const fixtureCatalog = JSON.parse(fixtureRaw);

test("accumulates same product+variant and keeps different variants separate", () => {
  const first = cart.addCartEntry([], { productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 1, maxQuantity: 10 });
  assert.equal(first.changed, true);

  const accumulated = cart.addCartEntry(first.entries, { productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 2, maxQuantity: 10 });
  assert.equal(accumulated.entries.length, 1);
  assert.equal(accumulated.entries[0].quantity, 3);

  const secondVariant = cart.addCartEntry(accumulated.entries, { productId: "ceto-bhb", variantId: "ceto-bhb-120", quantity: 1, maxQuantity: 5 });
  assert.equal(secondVariant.entries.length, 2);
  assert.equal(cart.countCartItems(secondVariant.entries), 4);
});

test("enforces CART_MAX_LINES, CART_MAX_QUANTITY, variant maxQuantity, and rejects invalid quantities", () => {
  const full = Array.from({ length: cart.CART_MAX_LINES }, (_, index) => ({
    productId: `prod-${index}`,
    variantId: `var-${index}`,
    quantity: 1,
  }));
  assert.equal(cart.addCartEntry(full, { productId: "extra", variantId: "v1" }).changed, false);

  const capped = cart.addCartEntry(
    [{ productId: "ceto-bhb", variantId: "ceto-bhb-120", quantity: 4 }],
    { productId: "ceto-bhb", variantId: "ceto-bhb-120", quantity: 3, maxQuantity: 5 },
  );
  assert.equal(capped.changed, true);
  assert.equal(capped.entries[0].quantity, 5);

  const atCap = cart.addCartEntry(capped.entries, { productId: "ceto-bhb", variantId: "ceto-bhb-120", quantity: 1, maxQuantity: 5 });
  assert.equal(atCap.changed, false);

  for (const invalidQty of [0, -1, 1.5, Number.NaN, cart.CART_MAX_QUANTITY + 1]) {
    assert.equal(cart.setCartEntryQuantity(capped.entries, "ceto-bhb", "ceto-bhb-120", invalidQty, 5).changed, false);
    assert.equal(cart.addCartEntry([], { productId: "p", variantId: "v", quantity: invalidQty }).changed, false);
  }
});

test("storage v3 uses key ceto.cart, stores only productId/variantId/quantity, and recovers safely", () => {
  assert.equal(storage.CART_STORAGE_KEY, "ceto.cart");
  assert.equal(storage.CART_STORAGE_VERSION, 3);

  const saved = [];
  const fakeStorage = {
    getItem: () => saved[0] ?? null,
    setItem: (_k, v) => { saved[0] = v; },
  };
  assert.equal(
    storage.writeCart(fakeStorage, [{ productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 2, priceMinor: 999, name: "PII" }]),
    true,
  );
  const serialized = JSON.parse(saved[0]);
  assert.deepEqual(serialized, {
    version: 3,
    items: [{ productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 2 }],
  });

  const cleanRead = storage.readCart(fakeStorage);
  assert.equal(cleanRead.storageAvailable, true);
  assert.equal(cleanRead.recoveredFromCorrupt, false);
  assert.deepEqual(cleanRead.entries, [{ productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 2 }]);

  assert.deepEqual(storage.parseCartStorageValue(null), { entries: [], recoveredFromCorrupt: false });
  assert.deepEqual(storage.parseCartStorageValue("{bad json"), { entries: [], recoveredFromCorrupt: true });
  assert.deepEqual(
    storage.parseCartStorageValue(JSON.stringify({ version: 2, items: [{ id: "old", quantity: 1 }] })),
    { entries: [], recoveredFromCorrupt: true },
  );

  const messyPayload = JSON.stringify({
    version: 3,
    items: [
      { productId: "", variantId: "v1", quantity: 1 },
      { productId: "p1", variantId: "v1", quantity: 0 },
      { productId: "p1", variantId: "v1", quantity: -2 },
      { productId: "p1", variantId: "v1", quantity: 1.5 },
      { productId: "p1", variantId: "v1", quantity: 2 },
      { productId: "p1", variantId: "v1", quantity: 4 },
      ...Array.from({ length: 25 }, (_, i) => ({ productId: `px-${i}`, variantId: "v", quantity: 1 })),
    ],
  });
  const recovered = storage.parseCartStorageValue(messyPayload);
  assert.equal(recovered.recoveredFromCorrupt, true);
  assert.equal(recovered.entries.length, cart.CART_MAX_LINES);
  assert.deepEqual(recovered.entries[0], { productId: "p1", variantId: "v1", quantity: 2 });

  const blocked = {
    getItem() { throw new Error("SecurityError"); },
    setItem() { throw new Error("QuotaExceededError"); },
  };
  assert.deepEqual(storage.readCart(blocked), { entries: [], storageAvailable: false, recoveredFromCorrupt: false });
  assert.equal(storage.writeCart(blocked, []), false);
});

test("reconcileCart computes confirmed totals from current catalog and detects inquiry, mixed, clamped, price-changed, removed, and unavailable items", () => {
  const confirmed = reconcile.reconcileCart(
    [
      { productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 2 },
      { productId: "botella-deportiva-ceto", variantId: "botella-750-rosa", quantity: 1 },
    ],
    fixtureCatalog.products,
  );
  assert.equal(confirmed.pricingMode, "confirmed");
  assert.equal(confirmed.confirmedSubtotalMinor, 2450000);
  assert.equal(confirmed.canCheckout, true);
  assert.equal(confirmed.activeItemCount, 3);

  const inquiry = reconcile.reconcileCart(
    [{ productId: "plan-personalizado", variantId: "plan-inicial", quantity: 2 }],
    fixtureCatalog.products,
  );
  assert.equal(inquiry.pricingMode, "inquiry");
  assert.equal(inquiry.confirmedSubtotalMinor, null);
  assert.equal(inquiry.pricedSubtotalMinor, null);
  assert.equal(inquiry.canCheckout, true);

  const mixed = reconcile.reconcileCart(
    [
      { productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 1 },
      { productId: "plan-personalizado", variantId: "plan-inicial", quantity: 1 },
    ],
    fixtureCatalog.products,
  );
  assert.equal(mixed.pricingMode, "mixed");
  assert.equal(mixed.confirmedSubtotalMinor, null);
  assert.equal(mixed.pricedSubtotalMinor, 1000000);
  assert.equal(mixed.inquiryLines.length, 1);
  assert.equal(mixed.canCheckout, true);

  const prevPrices = new Map([[reconcile.cartLineKey("ceto-bhb", "ceto-bhb-120"), 1500000]]);
  const clampedAndPriceChanged = reconcile.reconcileCart(
    [{ productId: "ceto-bhb", variantId: "ceto-bhb-120", quantity: 9 }],
    fixtureCatalog.products,
    prevPrices,
  );
  assert.equal(clampedAndPriceChanged.lines[0].quantity, 5);
  assert.equal(clampedAndPriceChanged.lines[0].lineTotalMinor, 9250000);
  assert.ok(clampedAndPriceChanged.notices.length >= 2);

  const blockedCheckout = reconcile.reconcileCart(
    [
      { productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 1 },
      { productId: "ceto-bhb", variantId: "ceto-bhb-especial", quantity: 1 },
      { productId: "missing-product", variantId: "missing-variant", quantity: 1 },
    ],
    fixtureCatalog.products,
  );
  assert.equal(blockedCheckout.canCheckout, false);
  assert.equal(blockedCheckout.hasRemovedOrUnavailable, true);
  assert.equal(blockedCheckout.lines[1].status, "unavailable");
  assert.equal(blockedCheckout.lines[2].status, "removed");
});
