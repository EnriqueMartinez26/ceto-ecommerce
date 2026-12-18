import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/shared/ui";
import layout from "@/shared/ui/layout.module.css";
import styles from "./not-found.module.css";

export default function NotFound() {
  return (
    <div className={styles.page}>
      <a className="skip-link" href="#main-content">
        Saltar al contenido principal
      </a>

      <SiteHeader />

      <main id="main-content" tabIndex={-1} className={`${styles.main} ${layout.container}`}>
        <div className={styles.codeCard} aria-hidden="true">
          <span>
            4<span className={styles.codeAccent}>0</span>4
          </span>
        </div>

        <div className={styles.content}>
          <p className={styles.eyebrow}>Página no encontrada</p>
          <h1 className={styles.title}>Esta dirección no está disponible.</h1>
          <p className={styles.description}>
            El enlace que abriste no existe o cambió de ubicación. Podés volver a la portada o ir directo a ver los productos.
          </p>
          <div className={styles.actions}>
            <Link className={styles.primaryLink} href="/">
              Volver al inicio
            </Link>
            <Link className={styles.secondaryLink} href="/productos">
              Ver productos
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
