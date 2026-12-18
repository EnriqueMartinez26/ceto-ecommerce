import Image from "next/image";
import layout from "@/shared/ui/layout.module.css";
import styles from "./home.module.css";

const STEPS = [
  {
    number: "1",
    title: "Elegís tus productos",
    description:
      "Seleccionás la presentación y la cantidad que necesitás. Si un artículo figura solo para consulta, también podés sumarlo para pedir cotización.",
    image: "/images/brand/paso-1-productos.png",
  },
  {
    number: "2",
    title: "Revisás tu pedido",
    description:
      "En el carrito ajustás cantidades y cargás tus datos básicos de contacto y localidad para dejar todo listo.",
    image: "/images/brand/paso-2-pedido.png",
  },
  {
    number: "3",
    title: "Coordinás envío y pago por WhatsApp",
    description:
      "Se abre WhatsApp con tu resumen armado para confirmar stock, medio de pago y entrega directamente con la vendedora.",
    image: "/images/brand/silueta-trazo.png",
  },
] as const;

export function HowToOrderSection() {
  return (
    <section className={styles.howToOrderSection} id="como-pedir" aria-labelledby="como-pedir-heading">
      <div className={layout.container}>
        <div className={styles.sectionHeader}>
          <h2 id="como-pedir-heading" className={styles.sectionTitle}>
            Cómo pedir
          </h2>
          <p className={styles.sectionLead}>
            Armás tu selección acá y cerrás el envío y el pago directamente por WhatsApp.
          </p>
        </div>

        <ol className={styles.stepsList}>
          {STEPS.map((step) => (
            <li className={styles.stepItem} key={step.number}>
              <div className={styles.stepIllustrationWrap} aria-hidden="true">
                <Image
                  src={step.image}
                  alt=""
                  width={136}
                  height={204}
                  loading="eager"
                  className={styles.stepIllustration}
                />
              </div>
              <div className={styles.stepMeta}>
                <span className={styles.stepNumeral} aria-hidden="true">
                  {step.number}.
                </span>
                <h3 className={styles.stepTitle}>{step.title}</h3>
                <p className={styles.stepDescription}>{step.description}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className={styles.shippingRow}>
          <p className={styles.shippingItem}>
            <strong>Córdoba Capital:</strong> envío por Uber Moto coordinado con la vendedora.
          </p>
          <p className={styles.shippingItem}>
            <strong>Resto del país:</strong> despacho por Correo Argentino con costo calculado aparte.
          </p>
        </div>
      </div>
    </section>
  );
}
