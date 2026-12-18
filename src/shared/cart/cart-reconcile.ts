import type { CatalogProduct, CommercialStatus } from "@/shared/commerce/catalog-types";
import { formatArsMinor } from "@/shared/format/ars";
import { CART_MAX_QUANTITY, type CartEntry } from "./cart-model";

export type ReconciledLineStatus = "ok" | "inquiry" | "removed" | "unavailable";

export type ReconciledCartLine = {
  productId: string;
  variantId: string;
  slug: string | null;
  productName: string;
  variantName: string;
  presentation: string | null;
  status: ReconciledLineStatus;
  commercialStatus: CommercialStatus | null;
  requestedQuantity: number;
  quantity: number;
  maxQuantity: number;
  unitPriceMinor: number | null;
  lineTotalMinor: number | null;
  notices: string[];
};

export type CartPricingMode = "empty" | "confirmed" | "inquiry" | "mixed";

export type ReconciledCart = {
  lines: ReconciledCartLine[];
  activeLines: ReconciledCartLine[];
  pricedLines: ReconciledCartLine[];
  inquiryLines: ReconciledCartLine[];
  removedOrUnavailableLines: ReconciledCartLine[];
  activeItemCount: number;
  confirmedSubtotalMinor: number | null;
  pricedSubtotalMinor: number | null;
  pricingMode: CartPricingMode;
  notices: string[];
  canCheckout: boolean;
  hasRemovedOrUnavailable: boolean;
};

export function cartLineKey(productId: string, variantId: string): string {
  return `${productId}::${variantId}`;
}

export function reconcileCart(
  entries: readonly CartEntry[],
  products: readonly CatalogProduct[],
  previousPrices?: ReadonlyMap<string, number | null>,
): ReconciledCart {
  const productById = new Map(products.map((product) => [product.id, product]));
  const lines: ReconciledCartLine[] = [];
  const notices: string[] = [];

  for (const entry of entries) {
    const key = cartLineKey(entry.productId, entry.variantId);
    const product = productById.get(entry.productId);
    const variant = product?.variants.find((item) => item.id === entry.variantId);

    if (!product || !variant) {
      const lineNotices = ["Esta opción ya no está disponible en el catálogo vigente."];
      lines.push({
        productId: entry.productId,
        variantId: entry.variantId,
        slug: null,
        productName: "Producto no disponible",
        variantName: "Opción retirada del catálogo",
        presentation: null,
        status: "removed",
        commercialStatus: null,
        requestedQuantity: entry.quantity,
        quantity: entry.quantity,
        maxQuantity: 0,
        unitPriceMinor: null,
        lineTotalMinor: null,
        notices: lineNotices,
      });
      notices.push(`Producto retirado (${entry.productId}): quitá esta línea para continuar.`);
      continue;
    }

    const lineNotices: string[] = [];
    const presentation = variant.presentation ?? product.presentation;

    if (
      variant.commercialStatus === "out_of_stock" ||
      variant.commercialStatus === "preliminary" ||
      variant.maxQuantity <= 0
    ) {
      const unavailableMsg =
        variant.commercialStatus === "out_of_stock"
          ? "Sin stock disponible en este momento."
          : "Opción en preparación; todavía no se puede pedir.";
      lineNotices.push(unavailableMsg);
      lines.push({
        productId: product.id,
        variantId: variant.id,
        slug: product.slug,
        productName: product.name,
        variantName: variant.name,
        presentation,
        status: "unavailable",
        commercialStatus: variant.commercialStatus,
        requestedQuantity: entry.quantity,
        quantity: entry.quantity,
        maxQuantity: 0,
        unitPriceMinor: variant.priceMinor,
        lineTotalMinor: null,
        notices: lineNotices,
      });
      notices.push(`${product.name} (${variant.name}): ${unavailableMsg}`);
      continue;
    }

    const effectiveMax = Math.min(CART_MAX_QUANTITY, variant.maxQuantity);
    const clampedQuantity = Math.max(1, Math.min(entry.quantity, effectiveMax));
    if (clampedQuantity < entry.quantity) {
      const clampNotice = `Cantidad ajustada de ${entry.quantity} a ${clampedQuantity} por límite disponible (${effectiveMax}).`;
      lineNotices.push(clampNotice);
      notices.push(`${product.name} (${variant.name}): ${clampNotice}`);
    }

    if (variant.commercialStatus === "inquiry_only" || variant.priceMinor === null) {
      if (previousPrices?.has(key)) {
        const prev = previousPrices.get(key);
        if (prev !== undefined && prev !== null) {
          const changeMsg = "El precio pasó a cotización por WhatsApp.";
          lineNotices.push(changeMsg);
          notices.push(`${product.name} (${variant.name}): ${changeMsg}`);
        }
      }

      lines.push({
        productId: product.id,
        variantId: variant.id,
        slug: product.slug,
        productName: product.name,
        variantName: variant.name,
        presentation,
        status: "inquiry",
        commercialStatus: variant.commercialStatus,
        requestedQuantity: entry.quantity,
        quantity: clampedQuantity,
        maxQuantity: effectiveMax,
        unitPriceMinor: null,
        lineTotalMinor: null,
        notices: lineNotices,
      });
      continue;
    }

    if (previousPrices?.has(key)) {
      const prev = previousPrices.get(key);
      if (prev !== undefined && prev !== variant.priceMinor) {
        const priceMsg =
          prev === null
            ? `Se confirmó el precio vigente: ${formatArsMinor(variant.priceMinor)}.`
            : `El precio cambió de ${formatArsMinor(prev)} a ${formatArsMinor(variant.priceMinor)}.`;
        lineNotices.push(priceMsg);
        notices.push(`${product.name} (${variant.name}): ${priceMsg}`);
      }
    }

    const rawLineTotal = variant.priceMinor * clampedQuantity;
    const lineTotalMinor = Number.isSafeInteger(rawLineTotal) ? rawLineTotal : null;

    lines.push({
      productId: product.id,
      variantId: variant.id,
      slug: product.slug,
      productName: product.name,
      variantName: variant.name,
      presentation,
      status: lineTotalMinor === null ? "inquiry" : "ok",
      commercialStatus: variant.commercialStatus,
      requestedQuantity: entry.quantity,
      quantity: clampedQuantity,
      maxQuantity: effectiveMax,
      unitPriceMinor: variant.priceMinor,
      lineTotalMinor,
      notices: lineNotices,
    });
  }

  const activeLines = lines.filter((line) => line.status === "ok" || line.status === "inquiry");
  const pricedLines = lines.filter((line) => line.status === "ok" && line.lineTotalMinor !== null);
  const inquiryLines = lines.filter((line) => line.status === "inquiry");
  const removedOrUnavailableLines = lines.filter(
    (line) => line.status === "removed" || line.status === "unavailable",
  );
  const hasRemovedOrUnavailable = removedOrUnavailableLines.length > 0;
  const activeItemCount = activeLines.reduce((sum, line) => sum + line.quantity, 0);

  let pricedSubtotalMinor: number | null = null;
  if (pricedLines.length > 0) {
    let sum = 0;
    let overflow = false;
    for (const line of pricedLines) {
      const next = sum + (line.lineTotalMinor ?? 0);
      if (!Number.isSafeInteger(next)) {
        overflow = true;
        break;
      }
      sum = next;
    }
    pricedSubtotalMinor = overflow ? null : sum;
  }

  let pricingMode: CartPricingMode;
  if (activeLines.length === 0) {
    pricingMode = "empty";
  } else if (inquiryLines.length === 0 && pricedSubtotalMinor !== null) {
    pricingMode = "confirmed";
  } else if (pricedLines.length === 0 || pricedSubtotalMinor === null) {
    pricingMode = "inquiry";
  } else {
    pricingMode = "mixed";
  }

  const confirmedSubtotalMinor = pricingMode === "confirmed" ? pricedSubtotalMinor : null;
  const canCheckout = activeLines.length > 0 && !hasRemovedOrUnavailable;

  return {
    lines,
    activeLines,
    pricedLines,
    inquiryLines,
    removedOrUnavailableLines,
    activeItemCount,
    confirmedSubtotalMinor,
    pricedSubtotalMinor,
    pricingMode,
    notices,
    canCheckout,
    hasRemovedOrUnavailable,
  };
}
