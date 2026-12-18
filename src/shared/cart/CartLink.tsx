"use client";

import Link from "next/link";
import { useCart } from "./CartProvider";
import styles from "./cart.module.css";

export function CartLink() {
  const { itemCount, hydrated } = useCart();
  const count = hydrated ? itemCount : 0;

  return (
    <Link className={styles.cartLink} href="/carrito">
      <span className={styles.cartLabel}>Carrito</span>
      <span className={styles.cartCount}>
        {count}
        <span className={styles.srOnly}>{count === 1 ? " producto" : " productos"}</span>
      </span>
    </Link>
  );
}
