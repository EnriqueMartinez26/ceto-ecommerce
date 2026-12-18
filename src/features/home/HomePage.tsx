import { Suspense } from "react";
import { CatalogShowcase } from "@/shared/commerce";
import { getServerStoreConfig } from "@/shared/commerce/server-catalog";
import { SiteFooter, SiteHeader } from "@/shared/ui";
import layout from "@/shared/ui/layout.module.css";
import { FaqSection } from "./FaqSection";
import { HeroSection } from "./HeroSection";
import { HowToOrderSection } from "./HowToOrderSection";
import styles from "./home.module.css";

async function HomeCatalogSection() {
  const storeConfig = await getServerStoreConfig();
  return <CatalogShowcase products={storeConfig.products} headingLevel="h3" />;
}

export function HomePage() {
  return (
    <div className={styles.home}>
      <a className="skip-link" href="#main-content">
        Saltar al contenido principal
      </a>

      <SiteHeader activeRoute="home" />

      <main id="main-content" tabIndex={-1}>
        <HeroSection />

        <section
          id="productos"
          className={styles.catalogSection}
          aria-labelledby="productos-heading"
        >
          <div className={layout.container}>
            <div className={styles.sectionHeader}>
              <h2 id="productos-heading" className={styles.sectionTitle}>
                Productos
              </h2>
              <p className={styles.sectionLead}>
                Elegí presentación y cantidad, o consultá disponibilidad antes de enviar tu pedido.
              </p>
            </div>

            <Suspense
              fallback={
                <p className={styles.catalogLoading}>
                  Cargando catálogo disponible…
                </p>
              }
            >
              <HomeCatalogSection />
            </Suspense>
          </div>
        </section>

        <HowToOrderSection />
        <FaqSection />
      </main>

      <SiteFooter />
    </div>
  );
}
