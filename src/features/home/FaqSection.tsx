import layout from "@/shared/ui/layout.module.css";
import styles from "./home.module.css";

const FAQS = [
  {
    question: "¿Cómo se realiza el pago?",
    answer:
      "Cuando enviás tu pedido por WhatsApp, la vendedora confirma disponibilidad, te informa el total final con envío si corresponde y te pasa los medios de pago disponibles.",
  },
  {
    question: "¿Cómo se coordina el envío?",
    answer:
      "En Córdoba Capital coordinamos la entrega por Uber Moto. Para el resto del país enviamos por Correo Argentino. El costo de envío se calcula aparte y se acuerda en el chat antes de despachar.",
  },
  {
    question: "¿Qué pasa si un producto figura solo para consulta o como ficha preliminar?",
    answer:
      "Si figura para consulta, podés agregarlo al carrito y enviarlo por WhatsApp para recibir precio y stock vigentes. Si figura como ficha preliminar, todavía estamos confirmando sus datos comerciales antes de habilitar pedidos.",
  },
  {
    question: "¿Tengo que ingresar mi dirección exacta o datos de tarjeta en la web?",
    answer:
      "No. En el carrito solo cargás tu nombre, localidad y provincia para preparar el mensaje. La dirección exacta de entrega y el pago se coordinan siempre por WhatsApp.",
  },
] as const;

export function FaqSection() {
  return (
    <section className={styles.faqSection} id="preguntas" aria-labelledby="preguntas-heading">
      <div className={layout.container}>
        <div className={styles.sectionHeader}>
          <h2 id="preguntas-heading" className={styles.sectionTitle}>
            Preguntas frecuentes
          </h2>
        </div>

        <div className={styles.faqList}>
          {FAQS.map((item) => (
            <details className={styles.faqItem} key={item.question}>
              <summary className={styles.faqSummary}>
                <span>{item.question}</span>
                <span className={styles.faqToggleIcon} aria-hidden="true">
                  +
                </span>
              </summary>
              <p className={styles.faqAnswer}>{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
