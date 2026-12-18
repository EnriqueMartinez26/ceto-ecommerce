import Image from "next/image";
import layout from "@/shared/ui/layout.module.css";
import styles from "./home.module.css";

const STEPS = [
  {
    number: "1",
    title: "Elegís tus productos",
    description:
      "Seleccionás la presentación y la cantidad que necesitás. Si un artículo figura solo para consulta, también podés sumarlo para pedir cotización.",
  },
  {
    number: "2",
    title: "Revisás tu pedido",
    description:
      "En el carrito ajustás cantidades y cargás tus datos básicos de contacto y localidad para dejar todo listo.",
  },
  {
    number: "3",
    title: "Coordinás envío y pago por WhatsApp",
    description:
      "Se abre WhatsApp con tu resumen armado para confirmar stock, medio de pago y entrega directamente con la vendedora.",
  },
] as const;

export function HowToOrderSection() {
  return (
    <section className={styles.howToOrderSection} id="como-pedir" aria-labelledby="como-pedir-heading">
      <div className={layout.container}>
        <div className={styles.howToHeaderRow}>
          <div className={styles.sectionHeader}>
            <h2 id="como-pedir-heading" className={styles.sectionTitle}>
              Cómo pedir
            </h2>
            <p className={styles.sectionLead}>
              Armás tu selección acá y cerrás el envío y el pago directamente por WhatsApp.
            </p>
          </div>
          <div className={styles.howToLineArt} aria-hidden="true">
            <Image
              src="/images/brand/silueta-trazo.png"
              alt=""
              width={132}
              height={198}
              className={styles.howToLineArtImage}
            />
          </div>
        </div>

        <ol className={styles.stepsList}>
          {STEPS.map((step) => (
            <li className={styles.stepItem} key={step.number}>
              <span className={styles.stepNumeral} aria-hidden="true">
                {step.number}.
              </span>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              <p className={styles.stepDescription}>{step.description}</p>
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
