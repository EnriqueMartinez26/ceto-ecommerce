"use server";

import { getServerStoreConfig } from "@/shared/commerce/server-catalog";
import type { StoreConfig } from "@/shared/commerce";

export async function refreshStoreConfigAction(): Promise<StoreConfig> {
  return getServerStoreConfig();
}
