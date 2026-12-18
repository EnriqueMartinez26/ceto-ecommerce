import { Suspense } from "react";
import { getServerStoreConfig } from "@/shared/commerce/server-catalog";
import { SiteFooter, SiteHeader } from "@/shared/ui";
import { refreshStoreConfigAction } from "../server/refresh-catalog";
import { CartView } from "./CartView";
import styles from "./cart.module.css";

async function CartContent() {
  const config = await getServerStoreConfig();
  return <CartView config={config} onRefreshCatalog={refreshStoreConfigAction} />;
}

export function CartPage() {
  return (
    <>
      <a className="skip-link" href="#main-content">
        Saltar al contenido principal
      </a>
      <SiteHeader activeRoute="cart" />
      <main className={styles.page} id="main-content" tabIndex={-1}>
        <Suspense fallback={<p className={styles.stateBox} role="status">Cargando tu carrito…</p>}>
          <CartContent />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
