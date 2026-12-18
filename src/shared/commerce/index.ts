export type {
  CatalogProduct,
  CatalogVariant,
  CommercialStatus,
  StoreConfig,
} from "./catalog-types";
export { storeConfig } from "./store-config";
export { CatalogShowcase } from "./CatalogShowcase";
export type { CatalogShowcaseProps } from "./CatalogShowcase";
export {
  WHATSAPP_MAX_ENCODED_LENGTH,
  WHATSAPP_MAX_URL_LENGTH,
  buildWhatsAppLink,
  buildWhatsAppMessage,
  isValidWhatsAppNumber,
  sanitizeNotes,
  sanitizeSingleLine,
  validateCustomerForm,
} from "./whatsapp";
export type {
  CustomerFormErrors,
  CustomerFormInput,
  CustomerFormValidation,
  SanitizedCustomerData,
  WhatsAppLinkResult,
} from "./whatsapp";
