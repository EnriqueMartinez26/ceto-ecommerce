"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { reconcileCart, useCart } from "@/shared/cart";
import type { StoreConfig, CatalogProduct } from "@/shared/commerce";
import {
  buildWhatsAppLink,
  buildWhatsAppMessage,
  validateCustomerForm,
  type CustomerFormErrors,
} from "@/shared/commerce";
import { formatArsMinor } from "@/shared/format/ars";
import styles from "./cart.module.css";

type CartViewProps = {
  config: StoreConfig;
  onRefreshCatalog?: () => Promise<StoreConfig>;
};

const DOUBLE_TAP_LOCK_MS = 1500;

function buildPriceSnapshot(products: readonly CatalogProduct[]): Map<string, number | null> {
  const snapshot = new Map<string, number | null>();
  for (const product of products) {
    for (const variant of product.variants) {
      snapshot.set(
        `${product.id}::${variant.id}`,
        variant.commercialStatus === "inquiry_only" ? null : variant.priceMinor,
      );
    }
  }
  return snapshot;
}

function lineStatusLabel(status: "ok" | "inquiry" | "removed" | "unavailable", commercialStatus: string | null): string {
  if (status === "inquiry") return "A cotizar";
  if (status === "removed") return "Retirado del catálogo";
  if (status === "unavailable") {
    return commercialStatus === "out_of_stock" ? "Agotado" : "En preparación";
  }
  return "Disponible";
}

export function CartView({ config, onRefreshCatalog }: CartViewProps) {
  const {
    entries,
    hydrated,
    persistence,
    recoveredFromCorrupt,
    canUndoEmpty,
    setQuantity,
    removeItem,
    emptyCart,
    undoEmptyCart,
    dismissRecoveryNotice,
  } = useCart();

  const [activeConfig, setActiveConfig] = useState<StoreConfig>(config);
  const [seenPrices, setSeenPrices] = useState<ReadonlyMap<string, number | null>>(() =>
    buildPriceSnapshot(config.products),
  );
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [customer, setCustomer] = useState({
    name: "",
    locality: "",
    province: "",
    postalCode: "",
    notes: "",
  });
  const [showErrors, setShowErrors] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [checkingBeforeLeave, setCheckingBeforeLeave] = useState(false);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const lockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    return () => {
      if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!onRefreshCatalog) return;
    const handleFocus = () => {
      void onRefreshCatalog().then((latest) => {
        setActiveConfig(latest);
      }).catch(() => {});
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [onRefreshCatalog]);

  const reconciled = useMemo(
    () => reconcileCart(entries, activeConfig.products, seenPrices),
    [entries, activeConfig.products, seenPrices],
  );

  const formValidation = useMemo(() => validateCustomerForm(customer), [customer]);
  const visibleErrors: CustomerFormErrors = showErrors ? formValidation.errors : {};

  const messagePreview = useMemo(
    () => buildWhatsAppMessage(reconciled, customer, activeConfig.brandName),
    [reconciled, customer, activeConfig.brandName],
  );

  const linkResult = useMemo(
    () => buildWhatsAppLink(activeConfig.whatsappNumber, messagePreview),
    [activeConfig.whatsappNumber, messagePreview],
  );

  const ctaLabel =
    reconciled.pricingMode === "confirmed"
      ? "Continuar a WhatsApp"
      : "Consultar por WhatsApp";

  function triggerDoubleTapLock() {
    setIsLocked(true);
    if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
    lockTimerRef.current = setTimeout(() => {
      setIsLocked(false);
    }, DOUBLE_TAP_LOCK_MS);
  }

  async function handleCopyMessage() {
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(messagePreview);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
      requestAnimationFrame(() => {
        fallbackTextareaRef.current?.select();
      });
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLocked || checkingBeforeLeave) return;

    setShowErrors(true);
    setPopupBlocked(false);

    if (!reconciled.canCheckout) return;

    if (!formValidation.valid) {
      const firstErrorField = (["name", "locality", "province", "postalCode", "notes"] as const).find(
        (field) => Boolean(formValidation.errors[field]),
      );
      if (firstErrorField) {
        const target = document.getElementById(`customer-${firstErrorField}`);
        target?.focus();
      }
      return;
    }

    let finalConfig = activeConfig;
    let finalReconciled = reconciled;
    if (onRefreshCatalog) {
      setCheckingBeforeLeave(true);
      try {
        const latest = await onRefreshCatalog();
        const checked = reconcileCart(entries, latest.products, seenPrices);
        const priceOrStatusChanged =
          !checked.canCheckout ||
          checked.confirmedSubtotalMinor !== reconciled.confirmedSubtotalMinor ||
          checked.pricingMode !== reconciled.pricingMode ||
          checked.notices.length !== reconciled.notices.length ||
          checked.notices.some((msg, idx) => msg !== reconciled.notices[idx]);
        setActiveConfig(latest);
        if (priceOrStatusChanged) {
          setCheckingBeforeLeave(false);
          return;
        }
        setSeenPrices(buildPriceSnapshot(latest.products));
        finalConfig = latest;
        finalReconciled = checked;
      } catch {
        // Proceed with current reconciled snapshot if transient refresh fails
      } finally {
        setCheckingBeforeLeave(false);
      }
    }

    const finalMessage = buildWhatsAppMessage(finalReconciled, customer, finalConfig.brandName);
    const finalLink = buildWhatsAppLink(finalConfig.whatsappNumber, finalMessage);
    if (finalLink.status !== "ready") return;

    triggerDoubleTapLock();

    const opened = window.open(finalLink.url, "_blank");
    if (opened) {
      opened.opener = null;
    } else {
      setPopupBlocked(true);
    }
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.backBar}>
        <Link className={styles.backLink} href="/productos">
          ← Seguir viendo productos
        </Link>
      </div>

      <section className={styles.intro} aria-labelledby="cart-title">
        <p className={styles.kicker}>REVISIÓN DE PEDIDO</p>
        <h1 className={styles.title} id="cart-title">
          Tu carrito
        </h1>
        <p className={styles.lead}>
          Controlá las opciones elegidas, completá tus datos de entrega y compartí el mensaje en
          WhatsApp.
        </p>
      </section>

      {hydrated && persistence === "unavailable" && (
        <p className={styles.noticeBanner} role="note">
          Este navegador no permite guardar el carrito automáticamente; si cerrás o recargás la
          página podés perder tu selección.
        </p>
      )}

      {hydrated && recoveredFromCorrupt && (
        <div className={styles.noticeBanner} role="status">
          <p className={styles.bannerText}>
            Recuperamos tu carrito descartando datos inválidos o desactualizados.
          </p>
          <button
            type="button"
            className={styles.inlineButton}
            onClick={dismissRecoveryNotice}
          >
            Entendido
          </button>
        </div>
      )}

      {hydrated && canUndoEmpty && (
        <div className={styles.undoBanner} role="status">
          <p className={styles.bannerText}>Vaciaste el carrito.</p>
          <button
            type="button"
            className={styles.inlineButton}
            onClick={() => {
              undoEmptyCart();
              setConfirmingClear(false);
            }}
          >
            Deshacer
          </button>
        </div>
      )}

      {!hydrated ? (
        <p className={styles.stateBox} role="status">
          Cargando tu carrito…
        </p>
      ) : reconciled.lines.length === 0 ? (
        <section className={styles.emptyState} aria-labelledby="empty-cart-title">
          <p className={styles.kicker}>CARRITO VACÍO</p>
          <h2 className={styles.emptyTitle} id="empty-cart-title">
            Todavía no agregaste productos.
          </h2>
          <p className={styles.emptyText}>
            Elegí una opción del catálogo para preparar tu pedido o consulta por WhatsApp.
          </p>
          <Link className={styles.primaryLink} href="/productos">
            Ver productos
          </Link>
        </section>
      ) : (
        <div className={styles.columns}>
          <div className={styles.mainColumn}>
            {reconciled.notices.length > 0 && (
              <section
                className={
                  reconciled.hasRemovedOrUnavailable
                    ? styles.alertBox
                    : styles.noticeBanner
                }
                role={reconciled.hasRemovedOrUnavailable ? "alert" : "status"}
                aria-label="Avisos sobre tu carrito"
              >
                <ul className={styles.noticeList}>
                  {reconciled.notices.map((notice, index) => (
                    <li key={`${notice}-${index}`}>{notice}</li>
                  ))}
                </ul>
              </section>
            )}

            <section className={styles.panel} aria-labelledby="items-heading">
              <div className={styles.panelHeader}>
                <h2 className={styles.panelTitle} id="items-heading">
                  Productos seleccionados
                </h2>
                {!confirmingClear ? (
                  <button
                    type="button"
                    className={styles.textButton}
                    onClick={() => setConfirmingClear(true)}
                  >
                    Vaciar carrito
                  </button>
                ) : (
                  <div className={styles.confirmClear} role="group" aria-label="Confirmar vaciado">
                    <span className={styles.confirmText}>¿Vaciar todo?</span>
                    <button
                      type="button"
                      className={styles.dangerButton}
                      onClick={() => {
                        emptyCart();
                        setConfirmingClear(false);
                      }}
                    >
                      Sí, vaciar
                    </button>
                    <button
                      type="button"
                      className={styles.inlineButton}
                      onClick={() => setConfirmingClear(false)}
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>

              <ul className={styles.itemsList}>
                {reconciled.lines.map((line) => {
                  const key = `${line.productId}::${line.variantId}`;
                  const label = `${line.productName} (${line.variantName})`;
                  const isActive = line.status === "ok" || line.status === "inquiry";

                  return (
                    <li className={styles.itemRow} key={key}>
                      <div className={styles.itemInfo}>
                        <div className={styles.itemTitleRow}>
                          <h3 className={styles.itemTitle}>{line.productName}</h3>
                          {line.status !== "ok" && (
                            <span
                              className={
                                line.status === "inquiry"
                                  ? `${styles.badge} ${styles.badgeConsult}`
                                  : `${styles.badge} ${styles.badgeError}`
                              }
                            >
                              {lineStatusLabel(line.status, line.commercialStatus)}
                            </span>
                          )}
                        </div>
                        <p className={styles.itemVariant}>
                          {line.variantName}
                          {line.presentation ? ` · ${line.presentation}` : ""}
                        </p>

                        <dl className={styles.linePrices}>
                          <div className={styles.linePricePair}>
                            <dt>Unitario</dt>
                            <dd>
                              {line.status === "ok" && line.unitPriceMinor !== null
                                ? formatArsMinor(line.unitPriceMinor)
                                : "A cotizar"}
                            </dd>
                          </div>
                          <div className={styles.linePricePair}>
                            <dt>Subtotal línea</dt>
                            <dd>
                              {line.status === "ok" && line.lineTotalMinor !== null
                                ? formatArsMinor(line.lineTotalMinor)
                                : "A cotizar"}
                            </dd>
                          </div>
                        </dl>

                        {line.notices.map((note, idx) => (
                          <p className={styles.lineNotice} key={`${key}-note-${idx}`}>
                            {note}
                          </p>
                        ))}
                      </div>

                      <div className={styles.itemControls}>
                        {isActive && (
                          <div
                            className={styles.stepper}
                            role="group"
                            aria-label={`Cantidad de ${label}`}
                          >
                            <button
                              type="button"
                              className={styles.stepperButton}
                              aria-label={`Disminuir cantidad de ${label}`}
                              disabled={line.quantity <= 1}
                              onClick={() =>
                                setQuantity(
                                  line.productId,
                                  line.variantId,
                                  line.quantity - 1,
                                  line.maxQuantity,
                                  label,
                                )
                              }
                            >
                              −
                            </button>
                            <span className={styles.stepperValue} aria-live="polite">
                              {line.quantity}
                            </span>
                            <button
                              type="button"
                              className={styles.stepperButton}
                              aria-label={`Aumentar cantidad de ${label}`}
                              disabled={line.quantity >= line.maxQuantity}
                              onClick={() =>
                                setQuantity(
                                  line.productId,
                                  line.variantId,
                                  line.quantity + 1,
                                  line.maxQuantity,
                                  label,
                                )
                              }
                            >
                              +
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          className={styles.removeButton}
                          onClick={() => removeItem(line.productId, line.variantId, label)}
                        >
                          Quitar <span className={styles.srOnly}>{label}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className={styles.panel} aria-labelledby="customer-form-title">
              <h2 className={styles.panelTitle} id="customer-form-title">
                Datos para coordinar el envío
              </h2>
              <p className={styles.privacyNote}>
                No guardamos tus datos personales en este sitio. La dirección exacta se coordina
                directamente en el chat de WhatsApp.
              </p>

              <form className={styles.form} id="whatsapp-order-form" noValidate onSubmit={handleSubmit}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="customer-name">
                    Nombre y apellido (obligatorio)
                  </label>
                  <input
                    id="customer-name"
                    name="name"
                    type="text"
                    className={styles.input}
                    value={customer.name}
                    onChange={(e) => setCustomer((prev) => ({ ...prev, name: e.target.value }))}
                    autoComplete="name"
                    maxLength={80}
                    required
                    aria-invalid={Boolean(visibleErrors.name)}
                    aria-describedby={visibleErrors.name ? "error-name" : undefined}
                  />
                  {visibleErrors.name && (
                    <p className={styles.fieldError} id="error-name" role="alert">
                      {visibleErrors.name}
                    </p>
                  )}
                </div>

                <div className={styles.fieldRow}>
                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="customer-locality">
                      Localidad (obligatorio)
                    </label>
                    <input
                      id="customer-locality"
                      name="locality"
                      type="text"
                      className={styles.input}
                      value={customer.locality}
                      onChange={(e) =>
                        setCustomer((prev) => ({ ...prev, locality: e.target.value }))
                      }
                      autoComplete="address-level2"
                      maxLength={80}
                      required
                      aria-invalid={Boolean(visibleErrors.locality)}
                      aria-describedby={visibleErrors.locality ? "error-locality" : undefined}
                    />
                    {visibleErrors.locality && (
                      <p className={styles.fieldError} id="error-locality" role="alert">
                        {visibleErrors.locality}
                      </p>
                    )}
                  </div>

                  <div className={styles.field}>
                    <label className={styles.label} htmlFor="customer-province">
                      Provincia (obligatorio)
                    </label>
                    <input
                      id="customer-province"
                      name="province"
                      type="text"
                      className={styles.input}
                      value={customer.province}
                      onChange={(e) =>
                        setCustomer((prev) => ({ ...prev, province: e.target.value }))
                      }
                      autoComplete="address-level1"
                      maxLength={60}
                      required
                      aria-invalid={Boolean(visibleErrors.province)}
                      aria-describedby={visibleErrors.province ? "error-province" : undefined}
                    />
                    {visibleErrors.province && (
                      <p className={styles.fieldError} id="error-province" role="alert">
                        {visibleErrors.province}
                      </p>
                    )}
                  </div>
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="customer-postalCode">
                    Código postal (opcional)
                  </label>
                  <input
                    id="customer-postalCode"
                    name="postalCode"
                    type="text"
                    className={styles.input}
                    value={customer.postalCode}
                    onChange={(e) =>
                      setCustomer((prev) => ({ ...prev, postalCode: e.target.value }))
                    }
                    autoComplete="postal-code"
                    maxLength={12}
                    aria-invalid={Boolean(visibleErrors.postalCode)}
                    aria-describedby={visibleErrors.postalCode ? "error-postalCode" : undefined}
                  />
                  {visibleErrors.postalCode && (
                    <p className={styles.fieldError} id="error-postalCode" role="alert">
                      {visibleErrors.postalCode}
                    </p>
                  )}
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="customer-notes">
                    Observaciones (opcional)
                  </label>
                  <textarea
                    id="customer-notes"
                    name="notes"
                    className={styles.textarea}
                    rows={3}
                    value={customer.notes}
                    onChange={(e) => setCustomer((prev) => ({ ...prev, notes: e.target.value }))}
                    maxLength={280}
                    aria-invalid={Boolean(visibleErrors.notes)}
                    aria-describedby={visibleErrors.notes ? "notes-hint error-notes" : "notes-hint"}
                  />
                  <span className={styles.fieldHint} id="notes-hint">
                    {customer.notes.length}/280 caracteres.
                  </span>
                  {visibleErrors.notes && (
                    <p className={styles.fieldError} id="error-notes" role="alert">
                      {visibleErrors.notes}
                    </p>
                  )}
                </div>
              </form>
            </section>

            {reconciled.activeLines.length > 0 && (
              <section className={styles.panel} aria-labelledby="preview-title">
                <h2 className={styles.panelTitle} id="preview-title">
                  Vista previa del mensaje
                </h2>
                <p className={styles.previewHint}>
                  Este es el texto exacto que vas a revisar y enviar en WhatsApp.
                </p>
                <pre className={styles.previewBox}>{messagePreview}</pre>
              </section>
            )}
          </div>

          <aside className={styles.summaryPanel} aria-labelledby="summary-title">
            <p className={styles.kicker}>RESUMEN</p>
            <h2 className={styles.panelTitle} id="summary-title">
              Detalle del pedido
            </h2>

            <dl className={styles.summaryRows}>
              <div className={styles.summaryRow}>
                <dt>Opciones activas</dt>
                <dd>{reconciled.activeLines.length}</dd>
              </div>
              <div className={styles.summaryRow}>
                <dt>Unidades</dt>
                <dd>{reconciled.activeItemCount}</dd>
              </div>

              {reconciled.pricingMode === "confirmed" && reconciled.confirmedSubtotalMinor !== null && (
                <div className={`${styles.summaryRow} ${styles.summaryTotal}`}>
                  <dt>Subtotal productos</dt>
                  <dd>{formatArsMinor(reconciled.confirmedSubtotalMinor)}</dd>
                </div>
              )}

              {reconciled.pricingMode === "inquiry" && (
                <div className={`${styles.summaryRow} ${styles.summaryTotal}`}>
                  <dt>Total productos</dt>
                  <dd>A cotizar por WhatsApp</dd>
                </div>
              )}

              {reconciled.pricingMode === "mixed" && reconciled.pricedSubtotalMinor !== null && (
                <div className={`${styles.summaryRow} ${styles.summaryTotal}`}>
                  <dt>Ítems con precio confirmado</dt>
                  <dd>{formatArsMinor(reconciled.pricedSubtotalMinor)}</dd>
                </div>
              )}

              <div className={styles.summaryRow}>
                <dt>Envío</dt>
                <dd>A coordinar</dd>
              </div>
            </dl>

            {reconciled.pricingMode === "mixed" && (
              <p className={styles.mixedNotice} role="note">
                Subtotal parcial: no incluye los ítems pendientes de cotización (
                {reconciled.inquiryLines
                  .map((item) => `${item.productName} — ${item.variantName}`)
                  .join(", ")}
                ).
              </p>
            )}

            <p className={styles.shippingNote}>{activeConfig.shippingSummary}</p>

            {reconciled.hasRemovedOrUnavailable && (
              <p className={styles.blockingNotice} role="alert">
                Quitá las opciones sin disponibilidad o retiradas del catálogo antes de enviar el
                mensaje.
              </p>
            )}

            <div className={styles.ctaStack}>
              {reconciled.activeLines.length === 0 ? (
                <Link className={styles.primaryLink} href="/productos">
                  Ver productos
                </Link>
              ) : linkResult.status === "missing_number" ? (
                <>
                  <button type="button" className={styles.disabledButton} disabled>
                    {ctaLabel}
                  </button>
                  <p className={styles.warningNote} role="status">
                    Todavía no hay un número de WhatsApp comercial configurado para recibir pedidos.
                    Copiá el mensaje para enviarlo cuando te lo indiquen.
                  </p>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={handleCopyMessage}
                  >
                    Copiar pedido
                  </button>
                </>
              ) : linkResult.status === "too_long" ? (
                <>
                  <p className={styles.warningNote} role="alert">
                    El pedido es muy extenso para abrirse con el texto precargado. Copialo y
                    pegalo directamente en el chat.
                  </p>
                  <button
                    type="button"
                    className={styles.primaryButton}
                    onClick={handleCopyMessage}
                  >
                    Copiar pedido
                  </button>
                  <a
                    className={styles.secondaryLink}
                    href={linkResult.chatOnlyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Abrir chat
                  </a>
                </>
              ) : (
                <>
                  <button
                    type="submit"
                    form="whatsapp-order-form"
                    className={
                      !reconciled.canCheckout || isLocked || checkingBeforeLeave
                        ? styles.disabledButton
                        : styles.primaryButton
                    }
                    disabled={!reconciled.canCheckout || isLocked || checkingBeforeLeave}
                  >
                    {checkingBeforeLeave ? "Verificando catálogo…" : ctaLabel}
                  </button>
                  <p className={styles.ctaHelper}>
                    Se abre WhatsApp con tu pedido listo. Tocá Enviar para compartirlo.
                  </p>

                  {popupBlocked && (
                    <div className={styles.popupFallback} role="status">
                      <p className={styles.bannerText}>
                        Si no se abrió WhatsApp automáticamente, usá este enlace directo o copiá el
                        texto:
                      </p>
                      <a
                        className={styles.secondaryLink}
                        href={linkResult.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Abrir chat con el pedido
                      </a>
                    </div>
                  )}

                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={handleCopyMessage}
                  >
                    Copiar pedido
                  </button>
                </>
              )}

              {copyStatus === "copied" && (
                <p className={styles.copySuccess} role="status">
                  Mensaje copiado al portapapeles.
                </p>
              )}

              {copyStatus === "failed" && (
                <div className={styles.fallbackBox} role="status">
                  <label className={styles.label} htmlFor="manual-copy-message">
                    No pudimos copiar automáticamente. Seleccioná y copiá el texto manualmente:
                  </label>
                  <textarea
                    id="manual-copy-message"
                    ref={fallbackTextareaRef}
                    className={styles.fallbackTextarea}
                    readOnly
                    rows={6}
                    value={messagePreview}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
