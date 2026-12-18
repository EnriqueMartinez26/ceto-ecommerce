"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CartLink } from "@/shared/cart";
import styles from "./SiteHeader.module.css";

export type SiteHeaderProps = {
  activeRoute?: "home" | "catalog" | "cart";
};

export function SiteHeader({ activeRoute }: SiteHeaderProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef(true);
  const [menuOpen, setMenuOpen] = useState(false);

  const productsHref = activeRoute === "home" ? "#productos" : "/productos";
  const howToOrderHref = activeRoute === "home" ? "#como-pedir" : "/#como-pedir";
  const faqHref = activeRoute === "home" ? "#preguntas" : "/#preguntas";

  useEffect(() => {
    return () => {
      document.body.classList.remove("mobile-menu-open");
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 640px)");
    const handleMediaChange = () => {
      if (media.matches && dialogRef.current?.open) {
        dialogRef.current.close();
      }
    };
    media.addEventListener("change", handleMediaChange);
    return () => media.removeEventListener("change", handleMediaChange);
  }, []);

  function openMenu() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    restoreFocusRef.current = true;
    dialog.showModal();
    document.body.classList.add("mobile-menu-open");
    setMenuOpen(true);
    closeButtonRef.current?.focus();
  }

  function closeMenu(restoreFocus = true) {
    restoreFocusRef.current = restoreFocus;
    const dialog = dialogRef.current;
    if (dialog?.open) {
      dialog.close();
    }
    document.body.classList.remove("mobile-menu-open");
    setMenuOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }

  function handleMobileNavClick(href: string) {
    closeMenu(false);
    const hashIndex = href.indexOf("#");
    if (hashIndex >= 0) {
      const targetId = href.slice(hashIndex + 1);
      requestAnimationFrame(() => {
        const target = document.getElementById(targetId);
        if (target) {
          if (!target.hasAttribute("tabindex")) {
            target.setAttribute("tabindex", "-1");
          }
          target.focus({ preventScroll: true });
        }
      });
    }
  }
  function handleDialogClose() {
    document.body.classList.remove("mobile-menu-open");
    setMenuOpen(false);
    if (restoreFocusRef.current) {
      triggerRef.current?.focus();
    }
    restoreFocusRef.current = true;
  }

  return (
    <>
      <header className={styles.header}>
        <div className={styles.inner}>
          <button
            ref={triggerRef}
            className={styles.menuTrigger}
            type="button"
            onClick={openMenu}
            aria-label="Abrir menú de navegación"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" focusable="false">
              <path d="M3 5.5H17M3 10H17M3 14.5H17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>

          <Link className={styles.brand} href="/" aria-label="Mejor Vida Ceto, inicio">
            <Image
              src="/images/brand/isotipo-cintura.png"
              alt=""
              width={32}
              height={32}
              className={styles.brandMark}
              aria-hidden="true"
              priority
            />
            <span>
              Mejor Vida <span className={styles.brandAccent}>Ceto</span>
            </span>
          </Link>

          <nav className={styles.desktopNav} aria-label="Navegación principal">
            <Link
              className={`${styles.navLink} ${activeRoute === "catalog" ? styles.navLinkActive : ""}`}
              href={productsHref}
              aria-current={activeRoute === "catalog" ? "page" : undefined}
            >
              Productos
            </Link>
            <Link className={styles.navLink} href={howToOrderHref}>
              Cómo pedir
            </Link>
          </nav>

          <div className={styles.cartSlot}>
            <CartLink />
          </div>
        </div>
      </header>

      <dialog
        ref={dialogRef}
        className={styles.mobileDialog}
        aria-label="Menú de navegación"
        onClose={handleDialogClose}
      >
        <div className={styles.mobileDialogHead}>
          <span className={styles.mobileDialogTitle}>Mejor Vida Ceto</span>
          <button
            ref={closeButtonRef}
            className={styles.mobileDialogClose}
            type="button"
            onClick={() => closeMenu(true)}
            aria-label="Cerrar menú"
          >
            ×
          </button>
        </div>

        <nav className={styles.mobileDialogNav} aria-label="Navegación móvil">
          <Link className={styles.mobileDialogLink} href="/" onClick={() => closeMenu(false)}>
            <span>Inicio</span>
            <span aria-hidden="true">→</span>
          </Link>
          <Link
            className={styles.mobileDialogLink}
            href={productsHref}
            onClick={() => handleMobileNavClick(productsHref)}
            aria-current={activeRoute === "catalog" ? "page" : undefined}
          >
            <span>Productos</span>
            <span aria-hidden="true">→</span>
          </Link>
          <Link
            className={styles.mobileDialogLink}
            href={howToOrderHref}
            onClick={() => handleMobileNavClick(howToOrderHref)}
          >
            <span>Cómo pedir</span>
            <span aria-hidden="true">→</span>
          </Link>
          <Link
            className={styles.mobileDialogLink}
            href={faqHref}
            onClick={() => handleMobileNavClick(faqHref)}
          >
            <span>Preguntas frecuentes</span>
            <span aria-hidden="true">→</span>
          </Link>
          <Link
            className={styles.mobileDialogLink}
            href="/carrito"
            onClick={() => closeMenu(false)}
            aria-current={activeRoute === "cart" ? "page" : undefined}
          >
            <span>Carrito</span>
            <span aria-hidden="true">→</span>
          </Link>
        </nav>

        <p className={styles.mobileDialogNote}>
          Elegí los productos, revisá tu pedido y coordiná el envío por WhatsApp.
        </p>
      </dialog>
    </>
  );
}
