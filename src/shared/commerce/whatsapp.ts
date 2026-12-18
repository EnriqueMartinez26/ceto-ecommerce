import type { ReconciledCart } from "../cart/cart-reconcile";
import { formatArsMinor } from "@/shared/format/ars";

export const WHATSAPP_MAX_ENCODED_LENGTH = 1800;
export const WHATSAPP_MAX_URL_LENGTH = 2000;

export type CustomerFormInput = {
  name: string;
  locality: string;
  province: string;
  postalCode?: string;
  notes?: string;
};

export type SanitizedCustomerData = {
  name: string;
  locality: string;
  province: string;
  postalCode: string;
  notes: string;
};

export type CustomerFormErrors = Partial<Record<keyof CustomerFormInput, string>>;

export type CustomerFormValidation = {
  valid: boolean;
  data: SanitizedCustomerData;
  errors: CustomerFormErrors;
};

export type WhatsAppLinkResult =
  | { status: "ready"; url: string; chatOnlyUrl: string }
  | { status: "missing_number" }
  | { status: "too_long"; chatOnlyUrl: string; encodedLength: number; urlLength: number };

export function isValidWhatsAppNumber(value: string | null | undefined): value is string {
  return typeof value === "string" && /^[1-9]\d{7,14}$/.test(value);
}

export function sanitizeSingleLine(value: string, maxLength = 80): string {
  const cleaned = value
    .replace(/[\r\n\t\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, maxLength).trim();
}

export function sanitizeNotes(value: string, maxLength = 280): string {
  const cleaned = value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cleaned.slice(0, maxLength).trim();
}

export function validateCustomerForm(input: CustomerFormInput): CustomerFormValidation {
  const rawName = sanitizeSingleLine(input.name ?? "", 200);
  const rawLocality = sanitizeSingleLine(input.locality ?? "", 200);
  const rawProvince = sanitizeSingleLine(input.province ?? "", 200);
  const rawPostal = sanitizeSingleLine(input.postalCode ?? "", 40);
  const rawNotes = sanitizeNotes(input.notes ?? "", 500);

  const errors: CustomerFormErrors = {};

  if (rawName.length < 2 || rawName.length > 80) {
    errors.name = "Ingresá tu nombre y apellido (entre 2 y 80 caracteres).";
  }
  if (rawLocality.length < 2 || rawLocality.length > 80) {
    errors.locality = "Ingresá tu localidad (entre 2 y 80 caracteres).";
  }
  if (rawProvince.length < 2 || rawProvince.length > 60) {
    errors.province = "Ingresá tu provincia (entre 2 y 60 caracteres).";
  }
  if (rawPostal.length > 12) {
    errors.postalCode = "El código postal no puede superar los 12 caracteres.";
  }
  if (rawNotes.length > 280) {
    errors.notes = "Las observaciones no pueden superar los 280 caracteres.";
  }

  const data: SanitizedCustomerData = {
    name: rawName.slice(0, 80).trim(),
    locality: rawLocality.slice(0, 80).trim(),
    province: rawProvince.slice(0, 60).trim(),
    postalCode: rawPostal.slice(0, 12).trim(),
    notes: rawNotes.slice(0, 280).trim(),
  };

  return {
    valid: Object.keys(errors).length === 0,
    data,
    errors,
  };
}

export function buildWhatsAppMessage(
  reconciled: ReconciledCart,
  customer: CustomerFormInput,
  brandName: string,
): string {
  const cleanBrand = sanitizeSingleLine(brandName, 60) || "Mejor Vida Ceto";
  const { data } = validateCustomerForm(customer);

  const lines: string[] = [];

  if (reconciled.pricingMode === "inquiry") {
    lines.push(`Hola ${cleanBrand}, quiero consultar por:`);
  } else if (reconciled.pricingMode === "mixed") {
    lines.push(`Hola ${cleanBrand}, quiero pedir y consultar por:`);
  } else {
    lines.push(`Hola ${cleanBrand}, quiero hacer un pedido:`);
  }

  for (const item of reconciled.activeLines) {
    const label = item.variantName
      ? `${item.productName} (${item.variantName})`
      : item.productName;
    if (item.status === "ok" && item.unitPriceMinor !== null && item.lineTotalMinor !== null) {
      lines.push(
        `- ${label} × ${item.quantity} — ${formatArsMinor(item.unitPriceMinor)} c/u (${formatArsMinor(item.lineTotalMinor)})`,
      );
    } else {
      lines.push(`- ${label} × ${item.quantity} — Precio a cotizar`);
    }
  }

  lines.push("");

  if (reconciled.pricingMode === "confirmed" && reconciled.confirmedSubtotalMinor !== null) {
    lines.push(`Subtotal productos: ${formatArsMinor(reconciled.confirmedSubtotalMinor)}`);
  } else if (reconciled.pricingMode === "mixed" && reconciled.pricedSubtotalMinor !== null) {
    const pendingList = reconciled.inquiryLines
      .map((item) => `${item.productName} (${item.variantName})`)
      .join(", ");
    lines.push(
      `Ítems con precio confirmado: ${formatArsMinor(reconciled.pricedSubtotalMinor)} (subtotal parcial, no incluye ítems a cotizar)`,
    );
    lines.push(`Pendiente de cotización: ${pendingList}`);
  } else if (reconciled.pricingMode === "inquiry") {
    lines.push("Total: a cotizar por WhatsApp");
  }

  lines.push("Envío: a coordinar por WhatsApp");

  const customerLines: string[] = [];
  if (data.name) customerLines.push(`Nombre: ${data.name}`);
  if (data.locality) customerLines.push(`Localidad: ${data.locality}`);
  if (data.province) customerLines.push(`Provincia: ${data.province}`);
  if (data.postalCode) customerLines.push(`CP: ${data.postalCode}`);
  if (data.notes) customerLines.push(`Observaciones: ${data.notes}`);

  if (customerLines.length > 0) {
    lines.push("");
    lines.push("Datos para coordinar entrega:");
    lines.push(...customerLines);
    lines.push("Dirección exacta: la comparto por este chat.");
  }

  return lines.join("\n");
}

export function buildWhatsAppLink(
  whatsappNumber: string | null | undefined,
  message: string,
): WhatsAppLinkResult {
  if (!isValidWhatsAppNumber(whatsappNumber)) {
    return { status: "missing_number" };
  }

  const chatOnlyUrl = `https://wa.me/${whatsappNumber}`;
  const encoded = encodeURIComponent(message);
  const url = `${chatOnlyUrl}?text=${encoded}`;

  if (encoded.length > WHATSAPP_MAX_ENCODED_LENGTH || url.length > WHATSAPP_MAX_URL_LENGTH) {
    return {
      status: "too_long",
      chatOnlyUrl,
      encodedLength: encoded.length,
      urlLength: url.length,
    };
  }

  return {
    status: "ready",
    url,
    chatOnlyUrl,
  };
}
