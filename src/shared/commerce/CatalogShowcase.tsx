"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/shared/cart";
import { formatArsMinor } from "@/shared/format/ars";
import { WaistSilhouette } from "@/shared/ui";
import type { CatalogProduct, CatalogVariant, CommercialStatus } from "./catalog-types";
import styles from "./CatalogShowcase.module.css";

export type CatalogShowcaseProps = {
  products: readonly CatalogProduct[];
  headingLevel?: "h2" | "h3";
  detailBaseHref?: string;
};

const STATUS_META: Record<CommercialStatus, { label: string; tone: "available" | "consult" | "outOfStock" | "muted" }> = {
  available: { label: "Disponible", tone: "available" },
  inquiry_only: { label: "A consultar", tone: "consult" },
  out_of_stock: { label: "Agotado", tone: "outOfStock" },
  preliminary: { label: "En preparación", tone: "muted" },
};

function defaultVariantId(variants: readonly CatalogVariant[]): string {
  const active =
    variants.find((variant) => variant.commercialStatus === "available" && variant.maxQuantity > 0) ??
    variants.find((variant) => variant.commercialStatus === "inquiry_only" && variant.maxQuantity > 0) ??
    variants[0];
  return active?.id ?? "";
}

function canAddVariant(variant: CatalogVariant): boolean {
  return (
    (variant.commercialStatus === "available" || variant.commercialStatus === "inquiry_only") &&
    variant.maxQuantity >= 1
  );
}

function actionLabel(variant: CatalogVariant): string {
  if (variant.commercialStatus === "out_of_stock") return "Agotado";
  if (variant.commercialStatus === "preliminary" || variant.maxQuantity < 1) return "En preparación";
  if (variant.commercialStatus === "inquiry_only" || variant.priceMinor === null) {
    return "Agregar para consultar";
  }
  return "Agregar al carrito";
}

function badgeClass(tone: "available" | "consult" | "outOfStock" | "muted"): string {
  if (tone === "available") return `${styles.badge} ${styles.badgeAvailable}`;
  if (tone === "consult") return `${styles.badge} ${styles.badgeConsult}`;
  if (tone === "outOfStock") return `${styles.badge} ${styles.badgeOutOfStock}`;
  return `${styles.badge} ${styles.badgeMuted}`;
}

function ProductCard({
  product,
  featured,
  headingLevel,
  detailBaseHref,
}: {
  product: CatalogProduct;
  featured: boolean;
  headingLevel: "h2" | "h3";
  detailBaseHref: string;
}) {
  const { addItem } = useCart();
  const [selectedId, setSelectedId] = useState<string>(() => defaultVariantId(product.variants));
  const [quantity, setQuantity] = useState<number>(1);
  const [addedFeedback, setAddedFeedback] = useState<{ text: string; changed: boolean } | null>(null);

  const selectedVariant =
    product.variants.find((variant) => variant.id === selectedId) ?? product.variants[0];
  if (!selectedVariant) return null;

  const statusInfo = STATUS_META[selectedVariant.commercialStatus];
  const actionable = canAddVariant(selectedVariant);
  const maxQty = Math.max(1, selectedVariant.maxQuantity);
  const safeQuantity = Math.max(1, Math.min(quantity, maxQty));
  const presentation = selectedVariant.presentation ?? product.presentation;
  const Heading = headingLevel;
  const detailHref = `${detailBaseHref}/${encodeURIComponent(product.slug)}`;

  function handleSelectVariant(variant: CatalogVariant) {
    setSelectedId(variant.id);
    setQuantity((prev) => Math.max(1, Math.min(prev, Math.max(1, variant.maxQuantity))));
    setAddedFeedback(null);
  }

  function handleAdd() {
    if (!actionable) return;
    const result = addItem({
      productId: product.id,
      variantId: selectedVariant.id,
      quantity: safeQuantity,
      maxQuantity: selectedVariant.maxQuantity,
      label: `${product.name} (${selectedVariant.name})`,
    });
    if (!result.changed) {
      setAddedFeedback({ text: result.message, changed: false });
      return;
    }
    setAddedFeedback({
      text:
        selectedVariant.commercialStatus === "inquiry_only" || selectedVariant.priceMinor === null
          ? `Agregado para consultar (${safeQuantity}).`
          : `Agregado al carrito (${safeQuantity}).`,
      changed: true,
    });
  }

  const hasConfirmedPrice =
    selectedVariant.priceMinor !== null && selectedVariant.commercialStatus !== "inquiry_only";
  const priceDisplay = hasConfirmedPrice
    ? formatArsMinor(selectedVariant.priceMinor!)
    : "Precio a confirmar";

  return (
    <article className={featured ? styles.featuredCard : styles.card}>
      {product.image ? (
        <div className={featured ? styles.featuredMedia : styles.cardMedia}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={styles.mediaImage}
            src={product.image.src}
            alt={product.image.alt}
          />
        </div>
      ) : featured ? (
        <aside className={styles.featuredEditorial} aria-label="Información de envío y coordinación">
          <span className={styles.visualKicker}>PEDIDOS Y ENVÍOS</span>
          <strong className={styles.visualTitle}>Coordinación directa por WhatsApp</strong>
          <p className={styles.visualMeta}>
            Córdoba Capital con Uber Moto y envíos al resto del país por Correo Argentino.
          </p>
          <WaistSilhouette variant="ribbon" className={styles.featuredRibbon} />
        </aside>
      ) : null}

      <div className={styles.cardBody}>
        <div className={styles.cardTop}>
          <span className={badgeClass(statusInfo.tone)}>{statusInfo.label}</span>
          <span className={styles.subtitle}>{product.subtitle}</span>
        </div>

        <Heading className={featured ? styles.featuredTitle : styles.cardTitle}>
          {product.name}
        </Heading>

        {presentation && <p className={styles.presentation}>{presentation}</p>}
        <p className={styles.description}>{product.description}</p>
        {product.notice && <p className={styles.notice}>{product.notice}</p>}

        {product.variants.length > 1 ? (
          <div className={styles.variantSection}>
            <span className={styles.variantLabel} id={`variants-${product.id}`}>
              Opción
            </span>
            <div
              className={styles.variantList}
              role="group"
              aria-labelledby={`variants-${product.id}`}
            >
              {product.variants.map((variant) => {
                const isSelected = variant.id === selectedVariant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    className={
                      isSelected
                        ? `${styles.variantButton} ${styles.variantButtonSelected}`
                        : styles.variantButton
                    }
                    aria-pressed={isSelected}
                    onClick={() => handleSelectVariant(variant)}
                  >
                    {variant.name}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className={styles.singleVariant}>Opción: {selectedVariant.name}</p>
        )}

        <div className={styles.priceRow}>
          <span className={styles.priceLabel}>
            {hasConfirmedPrice ? "Precio" : "Valor"}
          </span>
          <strong className={hasConfirmedPrice ? styles.priceValue : styles.pricePending}>
            {priceDisplay}
          </strong>
        </div>

        <div className={styles.controlsRow}>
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
            type="button"
            className={actionable ? styles.primaryButton : styles.disabledButton}
            disabled={!actionable}
            onClick={handleAdd}
          >
            {actionLabel(selectedVariant)}
          </button>
        </div>

        {addedFeedback && (
          <p
            className={addedFeedback.changed ? styles.feedback : styles.feedbackLimit}
            role="status"
          >
            <span>{addedFeedback.text}</span>{" "}
            <Link className={styles.feedbackLink} href="/carrito">
              Ver carrito
            </Link>
          </p>
        )}

        <div className={styles.detailRow}>
          <Link className={styles.detailLink} href={detailHref}>
            Ver detalles <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </article>
  );
}

export function CatalogShowcase({
  products,
  headingLevel = "h3",
  detailBaseHref = "/productos",
}: CatalogShowcaseProps) {
  if (products.length === 0) {
    return (
      <div className={styles.emptyState} role="status">
        <p className={styles.emptyText}>Todavía no hay productos publicados.</p>
      </div>
    );
  }

  if (products.length === 1) {
    return (
      <div className={styles.singleWrap}>
        <ProductCard
          product={products[0]}
          featured
          headingLevel={headingLevel}
          detailBaseHref={detailBaseHref}
        />
      </div>
    );
  }

  return (
    <ul className={styles.grid}>
      {products.map((product) => (
        <li key={product.id} className={styles.gridItem}>
          <ProductCard
            product={product}
            featured={false}
            headingLevel={headingLevel}
            detailBaseHref={detailBaseHref}
          />
        </li>
      ))}
    </ul>
  );
}
