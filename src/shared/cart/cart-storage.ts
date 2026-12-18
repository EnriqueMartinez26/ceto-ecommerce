import {
  CART_MAX_LINES,
  isValidCartEntry,
  type CartEntry,
  type CartState,
} from "./cart-model";

export const CART_STORAGE_KEY = "ceto.cart";
export const CART_STORAGE_VERSION = 3;

export interface CartStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

type StoredCart = {
  version: number;
  items: unknown;
};

export type CartParseResult = {
  entries: CartEntry[];
  recoveredFromCorrupt: boolean;
};

export type CartReadResult = CartParseResult & {
  storageAvailable: boolean;
};

export function parseCartStorageValue(value: string | null): CartParseResult {
  if (value === null) return { entries: [], recoveredFromCorrupt: false };

  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { entries: [], recoveredFromCorrupt: true };
    }
    const stored = parsed as Partial<StoredCart>;
    if (stored.version !== CART_STORAGE_VERSION || !Array.isArray(stored.items)) {
      return { entries: [], recoveredFromCorrupt: true };
    }

    const entries: CartEntry[] = [];
    const seenKeys = new Set<string>();
    let recoveredFromCorrupt = false;

    for (const item of stored.items) {
      if (!isValidCartEntry(item)) {
        recoveredFromCorrupt = true;
        continue;
      }

      const key = `${item.productId}\0${item.variantId}`;
      if (seenKeys.has(key)) {
        recoveredFromCorrupt = true;
        continue;
      }

      if (entries.length >= CART_MAX_LINES) {
        recoveredFromCorrupt = true;
        continue;
      }

      seenKeys.add(key);
      entries.push({
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
      });
    }

    return { entries, recoveredFromCorrupt };
  } catch {
    return { entries: [], recoveredFromCorrupt: true };
  }
}

export function serializeCartEntries(entries: CartState): string {
  const sanitizedItems: CartEntry[] = [];
  const seenKeys = new Set<string>();

  for (const entry of entries) {
    if (!isValidCartEntry(entry)) continue;
    const key = `${entry.productId}\0${entry.variantId}`;
    if (seenKeys.has(key) || sanitizedItems.length >= CART_MAX_LINES) continue;
    seenKeys.add(key);
    sanitizedItems.push({
      productId: entry.productId,
      variantId: entry.variantId,
      quantity: entry.quantity,
    });
  }

  return JSON.stringify({
    version: CART_STORAGE_VERSION,
    items: sanitizedItems,
  });
}

export function readCart(storage: CartStorage): CartReadResult {
  try {
    const raw = storage.getItem(CART_STORAGE_KEY);
    const parsed = parseCartStorageValue(raw);
    return { ...parsed, storageAvailable: true };
  } catch {
    return { entries: [], storageAvailable: false, recoveredFromCorrupt: false };
  }
}

export function writeCart(storage: CartStorage, entries: CartState): boolean {
  try {
    storage.setItem(CART_STORAGE_KEY, serializeCartEntries(entries));
    return true;
  } catch {
    return false;
  }
}

export function getBrowserCartStorage(): CartStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
