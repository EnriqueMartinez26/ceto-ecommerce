import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import type { CatalogProduct, CatalogVariant, CommercialStatus, StoreConfig } from "./catalog-types";
import { storeConfig } from "./store-config";

const VALID_STATUSES = new Set<CommercialStatus>([
  "available",
  "inquiry_only",
  "out_of_stock",
  "preliminary",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function parseVariant(raw: unknown): CatalogVariant | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== "string" || typeof raw.name !== "string") return null;
  if (typeof raw.commercialStatus !== "string" || !VALID_STATUSES.has(raw.commercialStatus as CommercialStatus)) {
    return null;
  }
  const priceMinor =
    raw.priceMinor === null
      ? null
      : typeof raw.priceMinor === "number" && Number.isSafeInteger(raw.priceMinor) && raw.priceMinor >= 0
        ? raw.priceMinor
        : undefined;
  if (priceMinor === undefined) return null;
  if (typeof raw.maxQuantity !== "number" || !Number.isSafeInteger(raw.maxQuantity) || raw.maxQuantity < 0) {
    return null;
  }
  return {
    id: raw.id,
    name: raw.name,
    presentation: asNullableString(raw.presentation),
    priceMinor,
    commercialStatus: raw.commercialStatus as CommercialStatus,
    maxQuantity: raw.maxQuantity,
  };
}

function parseProduct(raw: unknown): CatalogProduct | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== "string" ||
    typeof raw.slug !== "string" ||
    typeof raw.name !== "string" ||
    typeof raw.subtitle !== "string" ||
    typeof raw.description !== "string" ||
    !Array.isArray(raw.variants)
  ) {
    return null;
  }
  const variants = raw.variants.map(parseVariant).filter((v): v is CatalogVariant => v !== null);
  if (variants.length === 0) return null;

  let image: { src: string; alt: string } | null = null;
  if (isRecord(raw.image) && typeof raw.image.src === "string" && typeof raw.image.alt === "string") {
    image = { src: raw.image.src, alt: raw.image.alt };
  }

  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name,
    subtitle: raw.subtitle,
    presentation: asNullableString(raw.presentation),
    description: raw.description,
    image,
    ingredients: asNullableString(raw.ingredients),
    usage: asNullableString(raw.usage),
    notice: asNullableString(raw.notice),
    variants,
  };
}

function parseFixtureConfig(raw: unknown): StoreConfig | null {
  if (!isRecord(raw) || !Array.isArray(raw.products)) return null;
  const products = raw.products.map(parseProduct).filter((p): p is CatalogProduct => p !== null);
  const whatsappRaw = typeof raw.whatsappNumber === "string" ? raw.whatsappNumber.trim() : "";
  const whatsappNumber = /^[1-9]\d{7,14}$/.test(whatsappRaw) ? whatsappRaw : null;

  return {
    brandName: typeof raw.brandName === "string" && raw.brandName.trim() ? raw.brandName : storeConfig.brandName,
    currency: "ARS",
    locale: "es-AR",
    whatsappNumber,
    shippingSummary:
      typeof raw.shippingSummary === "string" && raw.shippingSummary.trim()
        ? raw.shippingSummary
        : storeConfig.shippingSummary,
    products,
  };
}

export async function getServerStoreConfig(): Promise<StoreConfig> {
  await connection();
  const fixturePath = process.env.CETO_E2E_FIXTURE_PATH?.trim();
  if (!fixturePath) return storeConfig;

  try {
    const resolved = path.isAbsolute(fixturePath)
      ? fixturePath
      : path.resolve(process.cwd(), fixturePath);
    const content = await readFile(resolved, "utf8");
    const parsed = parseFixtureConfig(JSON.parse(content));
    return parsed ?? storeConfig;
  } catch {
    return storeConfig;
  }
}
