export type CommercialStatus =
  | "available"
  | "inquiry_only"
  | "out_of_stock"
  | "preliminary";

export type CatalogVariant = {
  id: string;
  name: string;
  presentation: string | null;
  priceMinor: number | null;
  commercialStatus: CommercialStatus;
  maxQuantity: number;
};

export type CatalogProduct = {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  presentation: string | null;
  description: string;
  image: { src: string; alt: string } | null;
  ingredients: string | null;
  usage: string | null;
  notice: string | null;
  variants: readonly CatalogVariant[];
};

export type StoreConfig = {
  brandName: string;
  currency: "ARS";
  locale: "es-AR";
  whatsappNumber: string | null;
  shippingSummary: string;
  products: readonly CatalogProduct[];
};
