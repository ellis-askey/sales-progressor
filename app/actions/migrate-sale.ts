"use server";

import { requireSession } from "@/lib/session";
import { importSale, type MigrateSaleInput, type MigrateSaleResult } from "@/lib/services/sale-migration";

export type { MigrateSaleInput, MigrateSaleResult } from "@/lib/services/sale-migration";

export async function migrateBoardwalkSaleAction(input: MigrateSaleInput): Promise<MigrateSaleResult> {
  return importSale(await requireSession(), input);
}
