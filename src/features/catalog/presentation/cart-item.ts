import { CART_MAX_QUANTITY, type CartAddInput } from "@/shared/cart";
import type { StoreProduct } from "../model";

export function toCartItem(product: StoreProduct): CartAddInput {
  const detail =
    product.kind === "BASE" ? "Producto base" : `Combo de ${product.comboUnits} unidades`;

  return {
    productId: product.id,
    variantId: product.id,
    quantity: 1,
    maxQuantity: Math.max(1, Math.min(CART_MAX_QUANTITY, product.maxQuantity)),
    label: `${product.name} (${detail})`,
  };
}
