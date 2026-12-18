import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getServerStoreConfig } from "@/shared/commerce/server-catalog";
import { SiteFooter, SiteHeader } from "@/shared/ui";
import { getProduct } from "../server/catalog-api";
import { ProductAvailability } from "./ProductAvailability";
import { ProductPrice } from "./ProductPrice";
import { AddToCartButton } from "./AddToCartButton";
import { toCartItem } from "./cart-item";
import styles from "./catalog.module.css";

async function ProductContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug.length > 160 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) notFound();

  const result = await getProduct(slug);

  if (result.status === "not_found") notFound();

  if (result.status === "not_configured") {
    const config = await getServerStoreConfig();
    const product = config.products.find((item) => item.slug === slug);
    if (!product) notFound();

    return (
      <article className={styles.detailArticle}>
        {product.image ? (
          <div className={styles.detailMedia}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className={styles.detailImage}
              src={product.image.src}
              alt={product.image.alt}
            />
          </div>
        ) : (
          <div className={styles.detailVisual} aria-hidden="true">
            <span className={styles.detailVisualKicker}>{product.subtitle}</span>
            <strong className={styles.detailVisualTitle}>{product.name}</strong>
            {product.presentation && <span>{product.presentation}</span>}
          </div>
        )}

        <div className={styles.detailMain}>
          <div className={styles.detailCard}>
            <p className={styles.kicker}>{product.subtitle}</p>
            <h1 className={styles.detailTitle}>{product.name}</h1>
            {product.presentation && (
              <p className={styles.variantPresentation}>{product.presentation}</p>
            )}
            <p className={styles.description}>{product.description}</p>
            {product.notice && <p className={styles.note}>{product.notice}</p>}

            <section className={styles.sectionBlock} aria-labelledby="detail-purchase-title">
              <h2 className={styles.sectionHeading} id="detail-purchase-title">
                Opciones y disponibilidad
              </h2>
              <AddToCartButton product={product} />
            </section>

            {product.ingredients && (
              <section className={styles.sectionBlock} aria-labelledby="detail-ingredients-title">
                <h2 className={styles.sectionHeading} id="detail-ingredients-title">
                  Ingredientes informados
                </h2>
                <p className={styles.prose}>{product.ingredients}</p>
                <p className={styles.proseNote}>
                  Verificá cantidades, modo de uso y advertencias en el rótulo vigente.
                </p>
              </section>
            )}

            {product.usage && (
              <section className={styles.sectionBlock} aria-labelledby="detail-usage-title">
                <h2 className={styles.sectionHeading} id="detail-usage-title">
                  Modo de uso informado
                </h2>
                <p className={styles.prose}>{product.usage}</p>
              </section>
            )}
          </div>

          <p className={styles.note}>{config.shippingSummary}</p>
        </div>
      </article>
    );
  }

  if (result.status === "unavailable") {
    return (
      <div className={styles.state} role="alert">
        <p className={styles.stateText}>
          La ficha no está disponible en este momento. Volvé a intentarlo más tarde.
        </p>
        <Link className={styles.paginationLink} href="/productos">
          Volver al catálogo
        </Link>
      </div>
    );
  }

  const product = result.data;
  return (
    <article className={styles.detail}>
      <p className={styles.kicker}>
        {product.kind === "BASE" ? "PRODUCTO BASE" : `COMBO DE ${product.comboUnits} UNIDADES`}
      </p>
      <h1 className={styles.detailTitle}>{product.name}</h1>
      {product.presentation && <p className={styles.description}>{product.presentation}</p>}
      {product.ingredients && (
        <section className={styles.sectionBlock} aria-labelledby="ingredients-title">
          <h2 className={styles.sectionHeading} id="ingredients-title">
            Ingredientes informados
          </h2>
          <p className={styles.prose}>{product.ingredients}</p>
          <p className={styles.proseNote}>
            Verificá cantidades, modo de uso y advertencias en el rótulo vigente.
          </p>
        </section>
      )}
      {product.usage && (
        <section className={styles.sectionBlock} aria-labelledby="usage-title">
          <h2 className={styles.sectionHeading} id="usage-title">
            Modo de uso informado
          </h2>
          <p className={styles.prose}>{product.usage}</p>
        </section>
      )}
      <section className={styles.sectionBlock} aria-labelledby="price-title">
        <h2 className={styles.sectionHeading} id="price-title">
          Precio y disponibilidad
        </h2>
        <ProductPrice
          product={product}
          className={styles.prices}
          priceClassName={styles.price}
          compareClassName={styles.compare}
        />
        <ProductAvailability
          as="p"
          availability={product.availability}
          availableClassName={styles.available}
          unavailableClassName={styles.unavailable}
        />
        <AddToCartButton
          item={toCartItem(product)}
          disabled={product.availability !== "IN_STOCK" || product.maxQuantity === 0}
          label="Agregar al carrito"
        />
      </section>
    </article>
  );
}

export function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <>
      <a className="skip-link" href="#main-content">
        Saltar al contenido principal
      </a>
      <SiteHeader activeRoute="catalog" />
      <main className={styles.page} id="main-content" tabIndex={-1}>
        <div className={styles.backBar}>
          <Link className={styles.backLink} href="/productos">
            ← Ver catálogo
          </Link>
        </div>
        <Suspense fallback={<p className={styles.state} role="status">Cargando ficha…</p>}>
          <ProductContent params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
