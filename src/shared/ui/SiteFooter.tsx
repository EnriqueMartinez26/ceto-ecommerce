import Image from "next/image";
import Link from "next/link";
import layout from "./layout.module.css";
import styles from "./SiteFooter.module.css";

export function SiteFooter() {
  return (
    <footer className={styles.footer} id="contacto">
      <div className={layout.container}>
        <div className={styles.topRow}>
          <div className={styles.brandBlock}>
            <Image
              src="/images/brand/isotipo-cintura.png"
              alt=""
              width={44}
              height={44}
              loading="eager"
              className={styles.signatureMark}
              aria-hidden="true"
            />
            <div>
              <p className={styles.brandTitle}>Mejor Vida Ceto</p>
              <p className={styles.brandTagline}>
                Pedidos claros y coordinación directa por WhatsApp.
              </p>
            </div>
          </div>

          <nav className={styles.nav} aria-label="Navegación del pie de página">
            <Link className={styles.navLink} href="/#productos">
              Productos
            </Link>
            <Link className={styles.navLink} href="/#como-pedir">
              Cómo pedir
            </Link>
            <Link className={styles.navLink} href="/carrito">
              Carrito
            </Link>
          </nav>
        </div>

        <div className={styles.bottomRow}>
          <p className={styles.legalNote}>
            Envíos en Córdoba Capital por Uber Moto y al resto del país por Correo Argentino.
            Disponibilidad, medios de pago y costo de envío se confirman por WhatsApp antes de despachar.
          </p>
          <span className={styles.copyright}>© Mejor Vida Ceto</span>
        </div>
      </div>
    </footer>
  );
}
