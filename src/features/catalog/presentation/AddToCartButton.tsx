"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart, type CartAddInput } from "@/shared/cart";
import type { CatalogProduct, CatalogVariant, CommercialStatus } from "@/shared/commerce";
import { formatArsMinor } from "@/shared/format/ars";
import styles from "./catalog.module.css";

type SimpleAddProps = {
  item: CartAddInput;
  disabled?: boolean;
  label?: string;
  product?: never;
};

type CatalogProductPurchaseProps = {
  product: CatalogProduct;
  item?: never;
  disabled?: never;
  label?: never;
};

type AddToCartButtonProps = SimpleAddProps | CatalogProductPurchaseProps;

const STATUS_META: Record<CommercialStatus, { label: string; className: string }> = {
  available: { label: "Disponible", className: styles.available },
  inquiry_only: { label: "A consultar", className: styles.consult },
  out_of_stock: { label: "Agotado", className: styles.unavailable },
  preliminary: { label: "En preparación", className: styles.unavailable },
};

function defaultVariantId(variants: readonly CatalogVariant[]): string {
  const preferred =
    variants.find((variant) => variant.commercialStatus === "available" && variant.maxQuantity > 0) ??
    variants.find((variant) => variant.commercialStatus === "inquiry_only" && variant.maxQuantity > 0) ??
    variants[0];
  return preferred?.id ?? "";
}

function isActionable(variant: CatalogVariant): boolean {
  return (
    (variant.commercialStatus === "available" || variant.commercialStatus === "inquiry_only") &&
    variant.maxQuantity >= 1
  );
}

function resolveButtonLabel(variant: CatalogVariant): string {
  if (variant.commercialStatus === "out_of_stock") return "Agotado";
  if (variant.commercialStatus === "preliminary" || variant.maxQuantity < 1) return "En preparación";
  if (variant.commercialStatus === "inquiry_only" || variant.priceMinor === null) {
    return "Agregar para consultar";
  }
  return "Agregar al carrito";
}

function CatalogProductControls({ product }: { product: CatalogProduct }) {
  const { addItem } = useCart();
  const [selectedId, setSelectedId] = useState<string>(() => defaultVariantId(product.variants));
  const [quantity, setQuantity] = useState<number>(1);
  const [feedback, setFeedback] = useState<{ text: string; changed: boolean } | null>(null);

  const variant =
    product.variants.find((candidate) => candidate.id === selectedId) ?? product.variants[0];
  if (!variant) return null;

  const statusMeta = STATUS_META[variant.commercialStatus];
  const actionable = isActionable(variant);
  const maxQty = Math.max(1, variant.maxQuantity);
  const safeQuantity = Math.max(1, Math.min(quantity, maxQty));
  const priceDisplay =
    variant.priceMinor !== null && variant.commercialStatus !== "inquiry_only"
      ? formatArsMinor(variant.priceMinor)
      : "Precio a confirmar";

  function handleSelectVariant(nextVariant: CatalogVariant) {
    setSelectedId(nextVariant.id);
    setQuantity((prev) => Math.max(1, Math.min(prev, Math.max(1, nextVariant.maxQuantity))));
    setFeedback(null);
  }

  function handleAdd() {
    if (!actionable) return;
    const result = addItem({
      productId: product.id,
      variantId: variant.id,
      quantity: safeQuantity,
      maxQuantity: variant.maxQuantity,
      label: `${product.name} (${variant.name})`,
    });
    if (!result.changed) {
      setFeedback({ text: result.message, changed: false });
      return;
    }
    setFeedback({
      text:
        variant.commercialStatus === "inquiry_only" || variant.priceMinor === null
          ? `Agregado para consultar (${safeQuantity}).`
          : `Agregado al carrito (${safeQuantity}).`,
      changed: true,
    });
  }

  return (
    <div className={styles.purchaseBox}>
      <div className={styles.statusRow}>
        <span className={statusMeta.className}>{statusMeta.label}</span>
        {variant.presentation && <span className={styles.variantPresentation}>{variant.presentation}</span>}
      </div>

      {product.variants.length > 1 ? (
        <div className={styles.variantGroup}>
          <span className={styles.variantLabel} id={`detail-variants-${product.id}`}>
            Elegí una opción
          </span>
          <div
            className={styles.variantButtons}
            role="group"
            aria-labelledby={`detail-variants-${product.id}`}
          >
            {product.variants.map((option) => {
              const selected = option.id === variant.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={
                    selected
                      ? `${styles.variantButton} ${styles.variantButtonSelected}`
                      : styles.variantButton
                  }
                  aria-pressed={selected}
                  onClick={() => handleSelectVariant(option)}
                >
                  {option.name}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <p className={styles.variantSingle}>Opción: {variant.name}</p>
      )}

      <div className={styles.prices}>
        <strong className={styles.price}>{priceDisplay}</strong>
      </div>

      <div className={styles.actionRow}>
        {actionable && (
          <div className={styles.stepper} role="group" aria-label={`Cantidad de ${product.name}`}>
            <button
              type="button"
              className={styles.stepperButton}
              aria-label={`Disminuir cantidad de ${product.name}`}
              disabled={safeQuantity <= 1}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            >
              −
            </button>
            <span className={styles.stepperValue} aria-live="polite">
              {safeQuantity}
            </span>
            <button
              type="button"
              className={styles.stepperButton}
              aria-label={`Aumentar cantidad de ${product.name}`}
              disabled={safeQuantity >= maxQty}
              onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
            >
              +
            </button>
          </div>
        )}

        <button
          className={styles.addButton}
          type="button"
          disabled={!actionable}
          onClick={handleAdd}
        >
          {resolveButtonLabel(variant)}
        </button>
      </div>

      {feedback && (
        <p className={styles.addedFeedback} role="status">
          <span>{feedback.text}</span>{" "}
          <Link className={styles.addedLink} href="/carrito">
            Ir al carrito
          </Link>
        </p>
      )}
    </div>
  );
}

export function AddToCartButton(props: AddToCartButtonProps) {
  const { addItem } = useCart();

  if ("product" in props && props.product) {
    return <CatalogProductControls product={props.product} />;
  }

  const { item, disabled = false, label = "Agregar al carrito" } = props;
  return (
    <button
      className={styles.addButton}
      type="button"
      disabled={disabled}
      onClick={() => addItem(item)}
    >
      {disabled ? "No disponible" : label}
    </button>
  );
}
