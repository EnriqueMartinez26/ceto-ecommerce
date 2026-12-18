import type { StoreConfig } from "./catalog-types";

/**
 * CONFIGURACIÓN COMERCIAL CENTRALIZADA — Mejor Vida Ceto
 *
 * Para habilitar pedidos reales por WhatsApp y actualizar precios o disponibilidad:
 * 1. `whatsappNumber`: configurar con formato internacional solo dígitos (ej: "5493511234567",
 *    sin "+", sin espacios y sin "0" ni "15"), o definir la variable de entorno
 *    `NEXT_PUBLIC_WHATSAPP_NUMBER`. Mientras sea `null`, la redirección a WhatsApp permanece
 *    desactivada con aviso claro y opción de copiar el resumen.
 * 2. `products`: cada variante define su `id` estable, `priceMinor` en centavos ARS (ej. 1000000 = $ 10.000)
 *    o `null` si requiere cotización, y `commercialStatus`:
 *    - "available": habilitado para agregar al carrito y pedir por WhatsApp.
 *    - "inquiry_only": habilitado para agregar y consultar por WhatsApp (sin precio cerrado).
 *    - "out_of_stock": visible pero no se puede agregar.
 *    - "preliminary": ficha informativa sin venta ni consulta comercial habilitada.
 */
function resolveEnvWhatsAppNumber(): string | null {
  const raw = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() ?? "";
  return /^[1-9]\d{7,14}$/.test(raw) ? raw : null;
}

export const storeConfig: StoreConfig = {
  brandName: "Mejor Vida Ceto",
  currency: "ARS",
  locale: "es-AR",
  whatsappNumber: resolveEnvWhatsAppNumber(),
  shippingSummary:
    "Córdoba Capital (Uber Moto) o Resto del país (Correo Argentino). El costo y la entrega se coordinan por WhatsApp.",
  products: [
    {
      id: "ceto-bhb",
      slug: "ceto-bhb",
      name: "Ceto BHB",
      subtitle: "Suplemento dietario",
      presentation: "Presentación oficial en validación.",
      description:
        "Estamos finalizando la verificación del rótulo oficial y la disponibilidad para habilitar los pedidos online.",
      image: null,
      ingredients: null,
      usage: null,
      notice:
        "Ficha preliminar: publicaremos el precio y la habilitación de compra por WhatsApp apenas queden confirmados.",
      variants: [
        {
          id: "ceto-bhb-preliminar",
          name: "Presentación única a confirmar",
          presentation: null,
          priceMinor: null,
          commercialStatus: "preliminary",
          maxQuantity: 0,
        },
      ],
    },
  ],
};
