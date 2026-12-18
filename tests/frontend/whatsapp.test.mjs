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
const reconcileUrl = await transpileTypeScript("../../src/shared/cart/cart-reconcile.ts", {
  "@/shared/format/ars": arsUrl,
  "./cart-model": cartModelUrl,
});
const whatsappUrl = await transpileTypeScript("../../src/shared/commerce/whatsapp.ts", {
  "@/shared/format/ars": arsUrl,
  "@/shared/cart": reconcileUrl,
  "../cart/cart-reconcile": reconcileUrl,
});

const reconcile = await import(reconcileUrl);
const whatsapp = await import(whatsappUrl);

const fixtureRaw = await readFile(new URL("../fixtures/e2e-catalog.json", import.meta.url), "utf8");
const fixtureCatalog = JSON.parse(fixtureRaw);

test("isValidWhatsAppNumber enforces international digits only", () => {
  assert.equal(whatsapp.isValidWhatsAppNumber("5493510000000"), true);
  assert.equal(whatsapp.isValidWhatsAppNumber("5491112345678"), true);
  assert.equal(whatsapp.isValidWhatsAppNumber("+5493510000000"), false);
  assert.equal(whatsapp.isValidWhatsAppNumber("549 351 000 0000"), false);
  assert.equal(whatsapp.isValidWhatsAppNumber("0351151234567"), false);
  assert.equal(whatsapp.isValidWhatsAppNumber("1234567"), false);
  assert.equal(whatsapp.isValidWhatsAppNumber(null), false);
});

test("sanitizes single-line fields and bounds notes", () => {
  assert.equal(whatsapp.sanitizeSingleLine("  Ana\r\n  Pérez\t ", 80), "Ana Pérez");
  assert.equal(whatsapp.sanitizeSingleLine("A".repeat(120), 80).length, 80);
  assert.equal(whatsapp.sanitizeNotes(" Línea 1\r\n\r\n\r\n\r\nLínea 2 "), "Línea 1\n\nLínea 2");
  assert.equal(whatsapp.sanitizeNotes("B".repeat(400), 280).length, 280);
});

test("validateCustomerForm validates required fields without unrequested personal fields", () => {
  const invalid = whatsapp.validateCustomerForm({
    name: "A",
    locality: "",
    province: "C",
    postalCode: "1234567890123",
    notes: "x".repeat(281),
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.locality);
  assert.ok(invalid.errors.province);
  assert.ok(invalid.errors.postalCode);
  assert.ok(invalid.errors.notes);

  const valid = whatsapp.validateCustomerForm({
    name: "Lucía\nGómez",
    locality: "Córdoba",
    province: "Córdoba",
    postalCode: "",
    notes: "",
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.data.name, "Lucía Gómez");
});

test("buildWhatsAppMessage produces clean text without brackets or empty lines and distinguishes orders vs inquiries", () => {
  const customer = {
    name: "Lucía Gómez",
    locality: "Córdoba",
    province: "Córdoba",
    postalCode: "",
    notes: "",
  };

  const orderReconciled = reconcile.reconcileCart(
    [
      { productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 2 },
      { productId: "botella-deportiva-ceto", variantId: "botella-750-rosa", quantity: 1 },
    ],
    fixtureCatalog.products,
  );
  const orderMessage = whatsapp.buildWhatsAppMessage(orderReconciled, customer, "Mejor Vida Ceto");
  assert.match(orderMessage, /quiero hacer un pedido/i);
  assert.match(orderMessage, /Ceto BHB/);
  assert.match(orderMessage, /Frasco 60 cápsulas/);
  assert.match(orderMessage, /24\.500/);
  assert.doesNotMatch(orderMessage, /\[.*\]/);
  assert.doesNotMatch(orderMessage, /CP:/);
  assert.doesNotMatch(orderMessage, /Observaciones:/);

  const inquiryReconciled = reconcile.reconcileCart(
    [{ productId: "plan-personalizado", variantId: "plan-inicial", quantity: 1 }],
    fixtureCatalog.products,
  );
  const inquiryMessage = whatsapp.buildWhatsAppMessage(inquiryReconciled, customer, "Mejor Vida Ceto");
  assert.match(inquiryMessage, /consultar/i);
  assert.match(inquiryMessage, /a cotizar/i);

  const mixedReconciled = reconcile.reconcileCart(
    [
      { productId: "ceto-bhb", variantId: "ceto-bhb-60", quantity: 1 },
      { productId: "plan-personalizado", variantId: "plan-inicial", quantity: 1 },
    ],
    fixtureCatalog.products,
  );
  const mixedMessage = whatsapp.buildWhatsAppMessage(mixedReconciled, customer, "Mejor Vida Ceto");
  assert.match(mixedMessage, /subtotal parcial/i);
  assert.match(mixedMessage, /Pendiente de cotización/i);
  assert.match(mixedMessage, /Plan personalizado/);
});

test("buildWhatsAppLink handles ready, missing_number, and too_long without truncating or double-encoding", () => {
  const missing = whatsapp.buildWhatsAppLink(null, "Hola pedido");
  assert.deepEqual(missing, { status: "missing_number" });

  const message = "Hola Mejor Vida Ceto, quiero hacer un pedido:\n- Ceto BHB × 1 ($ 10.000)";
  const ready = whatsapp.buildWhatsAppLink("5493510000000", message);
  assert.equal(ready.status, "ready");
  assert.ok(ready.url.startsWith("https://wa.me/5493510000000?text="));
  const rawEncoded = ready.url.split("?text=")[1];
  assert.equal(decodeURIComponent(rawEncoded), message);
  assert.equal(rawEncoded.includes("%25"), false);

  const longMessage = "Detalle ".repeat(400);
  const tooLong = whatsapp.buildWhatsAppLink("5493510000000", longMessage);
  assert.equal(tooLong.status, "too_long");
  assert.equal(tooLong.chatOnlyUrl, "https://wa.me/5493510000000");
});
