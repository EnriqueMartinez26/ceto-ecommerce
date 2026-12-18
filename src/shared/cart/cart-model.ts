export const CART_MAX_LINES = 20;
export const CART_MAX_QUANTITY = 99;

export type CartEntry = {
  productId: string;
  variantId: string;
  quantity: number;
};

export type CartAddInput = {
  productId: string;
  variantId: string;
  quantity?: number;
  maxQuantity?: number;
  label?: string;
};

export type CartState = readonly CartEntry[];

export type CartUpdate = {
  entries: CartEntry[];
  changed: boolean;
  message: string;
};

export function isValidCartId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim() === value &&
    value.length <= 120 &&
    !/[\r\n\0]/.test(value)
  );
}

export function isValidCartQuantity(value: unknown, maxQuantity = CART_MAX_QUANTITY): value is number {
  const cap = Number.isSafeInteger(maxQuantity)
    ? Math.max(0, Math.min(CART_MAX_QUANTITY, maxQuantity))
    : CART_MAX_QUANTITY;
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= cap;
}

export function isValidCartEntry(value: unknown): value is CartEntry {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const candidate = value as Partial<CartEntry>;
  return (
    isValidCartId(candidate.productId) &&
    isValidCartId(candidate.variantId) &&
    isValidCartQuantity(candidate.quantity, CART_MAX_QUANTITY)
  );
}

function resolveCap(maxQuantity?: number): number {
  if (maxQuantity === undefined) return CART_MAX_QUANTITY;
  if (!Number.isSafeInteger(maxQuantity) || maxQuantity < 0) return 0;
  return Math.min(CART_MAX_QUANTITY, maxQuantity);
}

export function addCartEntry(entries: CartState, input: CartAddInput): CartUpdate {
  if (!isValidCartId(input.productId) || !isValidCartId(input.variantId)) {
    return { entries: [...entries], changed: false, message: "No se pudo agregar esta opción al carrito." };
  }

  const cap = resolveCap(input.maxQuantity);
  if (cap < 1) {
    return { entries: [...entries], changed: false, message: "Esta opción no está disponible para agregar." };
  }

  const quantity = input.quantity ?? 1;
  if (!isValidCartQuantity(quantity, cap)) {
    return { entries: [...entries], changed: false, message: `Podés agregar entre 1 y ${cap} unidades.` };
  }

  const label = input.label?.trim() || "El producto";
  const existingIndex = entries.findIndex(
    (entry) => entry.productId === input.productId && entry.variantId === input.variantId,
  );

  if (existingIndex < 0 && entries.length >= CART_MAX_LINES) {
    return {
      entries: [...entries],
      changed: false,
      message: `El carrito admite hasta ${CART_MAX_LINES} opciones distintas.`,
    };
  }

  const next = [...entries];
  if (existingIndex >= 0) {
    const existing = next[existingIndex];
    if (existing.quantity >= cap) {
      return {
        entries: [...entries],
        changed: false,
        message: `${label} ya está en el carrito con el máximo de ${cap} unidades.`,
      };
    }

    const nextQuantity = Math.min(cap, existing.quantity + quantity);
    next[existingIndex] = {
      productId: existing.productId,
      variantId: existing.variantId,
      quantity: nextQuantity,
    };
    const reachedCap = existing.quantity + quantity > cap;
    return {
      entries: next,
      changed: true,
      message: reachedCap
        ? `La cantidad de ${label} quedó limitada a ${cap} unidades.`
        : `Cantidad de ${label} actualizada en el carrito (${nextQuantity}).`,
    };
  }

  next.push({
    productId: input.productId,
    variantId: input.variantId,
    quantity,
  });

  return {
    entries: next,
    changed: true,
    message: `${label} se agregó al carrito.`,
  };
}

export function setCartEntryQuantity(
  entries: CartState,
  productId: string,
  variantId: string,
  quantity: number,
  maxQuantity = CART_MAX_QUANTITY,
  label?: string,
): CartUpdate {
  const index = entries.findIndex(
    (entry) => entry.productId === productId && entry.variantId === variantId,
  );
  if (index < 0) return { entries: [...entries], changed: false, message: "" };

  const cap = resolveCap(maxQuantity);
  if (cap < 1) {
    return { entries: [...entries], changed: false, message: "Esta opción no tiene unidades disponibles." };
  }

  if (!isValidCartQuantity(quantity, cap)) {
    return {
      entries: [...entries],
      changed: false,
      message: `La cantidad permitida es entre 1 y ${cap}.`,
    };
  }

  if (entries[index].quantity === quantity) {
    return { entries: [...entries], changed: false, message: "" };
  }

  const next = [...entries];
  next[index] = { ...next[index], quantity };
  const name = label?.trim() || "este producto";
  return { entries: next, changed: true, message: `Cantidad de ${name} actualizada a ${quantity}.` };
}

export function removeCartEntry(
  entries: CartState,
  productId: string,
  variantId: string,
  label?: string,
): CartUpdate {
  const target = entries.find(
    (entry) => entry.productId === productId && entry.variantId === variantId,
  );
  if (!target) return { entries: [...entries], changed: false, message: "" };
  const name = label?.trim() || "El producto";
  return {
    entries: entries.filter(
      (entry) => !(entry.productId === productId && entry.variantId === variantId),
    ),
    changed: true,
    message: `${name} se quitó del carrito.`,
  };
}

export function clearCartEntries(entries: CartState): CartUpdate {
  if (entries.length === 0) return { entries: [], changed: false, message: "" };
  return {
    entries: [],
    changed: true,
    message: "Se vació el carrito. Podés deshacer esta acción.",
  };
}

export function countCartItems(entries: CartState): number {
  return entries.reduce((total, entry) => total + entry.quantity, 0);
}
