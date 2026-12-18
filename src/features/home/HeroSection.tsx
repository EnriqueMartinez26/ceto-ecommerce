import Image from "next/image";
import { WaistSilhouette } from "@/shared/ui";
import layout from "@/shared/ui/layout.module.css";
import styles from "./home.module.css";

export function HeroSection() {
  return (
    <section className={styles.hero} id="inicio" aria-labelledby="hero-title">
      <div className={styles.heroBackdrop} aria-hidden="true">
        <Image
          src="/images/brand/hero-panoramica.png"
          alt=""
          fill
          priority
          quality={95}
          sizes="100vw"
          className={styles.heroBackdropImage}
        />
        <div className={styles.heroBackdropScrim} />
        <WaistSilhouette variant="ribbon" className={styles.heroRibbon} />
      </div>

      <div className={`${layout.container} ${layout.grid} ${styles.heroInner}`}>
        <div className={styles.heroCopy}>
          <p className={styles.heroEyebrow}>Mejor Vida Ceto · Córdoba y todo el país</p>
          <h1 id="hero-title" className={styles.heroTitle}>
            Bienestar a tu ritmo.
          </h1>
          <p className={styles.heroLead}>
            Elegí los productos, revisá tu pedido y coordiná el envío por WhatsApp.
          </p>
          <div className={styles.heroActions}>
            <a className={styles.heroPrimaryCta} href="#productos">
              Ver productos
            </a>
            <a className={styles.heroSecondaryLink} href="#como-pedir">
              Cómo pedir
            </a>
          </div>
        </div>

        <div className={styles.heroMobileVisual} aria-hidden="true">
          <Image
            src="/images/brand/hero-panoramica.png"
            alt=""
            fill
            priority
            quality={95}
            sizes="(max-width: 767px) 100vw, 1px"
            className={styles.heroMobileImage}
          />
          <WaistSilhouette variant="ribbon" className={styles.heroMobileRibbon} />
        </div>
      </div>
    </section>
  );
}
