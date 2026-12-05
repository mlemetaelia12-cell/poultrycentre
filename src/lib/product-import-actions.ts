"use server";

import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { auditLogs, batches, categories, operationRequests, products, stockMovements, warehouses } from "@/db/schema";
import { requirePermission, requestMeta, sha256 } from "@/lib/auth";
import { todayDateTz } from "@/lib/format";

type ImportActionState = { error?: string; success?: string };
const uuid = z.string().uuid();
const importRowsSchema = z.array(z.object({
  row: z.number().int().positive(),
  sku: z.string().trim().min(2).max(64),
  barcode: z.string().trim().max(80),
  name: z.string().trim().min(2).max(180),
  category: z.string().trim().max(100),
  baseUnit: z.string().trim().min(1).max(24),
  buyingPrice: z.number().finite().min(0).max(9999999999),
  retailPrice: z.number().finite().min(0).max(9999999999),
  wholesalePrice: z.number().finite().min(0).max(9999999999),
  minimumPrice: z.number().finite().min(0).max(9999999999),
  reorderLevel: z.number().finite().min(0).max(999999999),
  openingStock: z.number().finite().min(0).max(100000000),
  batchNumber: z.string().trim().max(100),
  expiryDate: z.string().max(10),
})).min(1).max(500);

export async function importProductsAction(_previous: ImportActionState, formData: FormData): Promise<ImportActionState> {
  const actor = await requirePermission("products:write", true);
  const rawItems = formData.get("items");
  const rawKey = formData.get("idempotencyKey");
  if (typeof rawItems !== "string" || rawItems.length > 1_500_000) return { error: "The import file is too large. Split it into smaller files." };
  if (typeof rawKey !== "string" || !uuid.safeParse(rawKey).success) return { error: "Refresh the page and try importing again." };
  let decoded: unknown;
  try { decoded = JSON.parse(rawItems); } catch { return { error: "The product data could not be read. Upload the file again." }; }
  const parsed = importRowsSchema.safeParse(decoded);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the product rows." };
  const rows = parsed.data;
  const skuSet = new Set<string>(), barcodeSet = new Set<string>();
  for (const row of rows) {
    const sku = row.sku.toLowerCase(), barcode = row.barcode.toLowerCase();
    if (skuSet.has(sku)) return { error: "Duplicate SKU in the uploaded file: " + row.sku };
    if (barcode && barcodeSet.has(barcode)) return { error: "Duplicate barcode in the uploaded file: " + row.barcode };
    if (row.minimumPrice > row.retailPrice || row.minimumPrice > row.wholesalePrice) return { error: "Minimum price cannot exceed retail or wholesale price for " + row.name + "." };
    if (row.openingStock > 0) {
      if (!row.batchNumber) return { error: "Batch number is required for opening stock: " + row.name };
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.expiryDate) || row.expiryDate < todayDateTz() || Number.isNaN(Date.parse(row.expiryDate + "T00:00:00Z"))) return { error: "A valid future expiry date is required for opening stock: " + row.name };
    }
    skuSet.add(sku);
    if (barcode) barcodeSet.add(barcode);
  }
  const db = getDb();
  const categoryRows = await db.select({ id: categories.id, name: categories.name }).from(categories).where(eq(categories.active, true));
  const categoryIds = new Map(categoryRows.map((item) => [item.name.trim().toLowerCase(), item.id]));
  const fingerprint = sha256(JSON.stringify({ actorId: actor.id, rows }));
  try {
    const result = await db.transaction(async (tx) => {
      const [claim] = await tx.insert(operationRequests).values({ actorId: actor.id, scope: "products.bulk_import", idempotencyKey: rawKey, fingerprint }).onConflictDoNothing().returning({ id: operationRequests.id });
      if (!claim) {
        const [prior] = await tx.select().from(operationRequests).where(and(eq(operationRequests.actorId, actor.id), eq(operationRequests.scope, "products.bulk_import"), eq(operationRequests.idempotencyKey, rawKey))).for("update").limit(1);
        if (!prior || prior.fingerprint !== fingerprint) throw new Error("This import key was already used with different data. Refresh and review the file.");
        if (!prior.entityId) throw new Error("This import is already being processed. Check Products before trying again.");
        return { duplicate: true as const };
      }
      const existing = await tx.select({ sku: products.sku, barcode: products.barcode }).from(products);
      const existingSkus = new Set(existing.map((item) => item.sku.toLowerCase()));
      const existingBarcodes = new Set(existing.map((item) => (item.barcode ?? "").toLowerCase()).filter(Boolean));
      for (const row of rows) {
        if (existingSkus.has(row.sku.toLowerCase())) throw new Error("SKU already exists: " + row.sku + ". No products were imported.");
        if (row.barcode && existingBarcodes.has(row.barcode.toLowerCase())) throw new Error("Barcode already exists for " + row.name + ". No products were imported.");
      }
      let openingStockCount = 0;
      let firstProductId = "";
      const [openingWarehouse] = await tx.select({ id: warehouses.id }).from(warehouses)
        .where(and(eq(warehouses.locationType, "warehouse"), eq(warehouses.isDefault, true), eq(warehouses.active, true)))
        .limit(1);
      if (rows.some((row) => row.openingStock > 0) && !openingWarehouse) {
        throw new Error("Create an active default warehouse before importing opening stock.");
      }
      for (const row of rows) {
        const [created] = await tx.insert(products).values({
          sku: row.sku.trim(), barcode: row.barcode.trim() || null, name: row.name.trim(),
          categoryId: categoryIds.get(row.category.trim().toLowerCase()) ?? null,
          baseUnit: row.baseUnit.trim(), buyingPrice: row.buyingPrice.toFixed(2), retailPrice: row.retailPrice.toFixed(2),
          wholesalePrice: row.wholesalePrice.toFixed(2), minimumPrice: row.minimumPrice.toFixed(2), reorderLevel: row.reorderLevel.toFixed(3),
        }).returning({ id: products.id });
        const productId = created.id;
        if (!firstProductId) firstProductId = productId;
        if (row.openingStock > 0) {
          const [batch] = await tx.insert(batches).values({
            productId, warehouseId: openingWarehouse!.id, batchNumber: row.batchNumber.trim(), expiryDate: row.expiryDate,
            quantityReceived: row.openingStock.toFixed(3), quantityRemaining: row.openingStock.toFixed(3),
            unitCost: row.buyingPrice.toFixed(2), purchaseId: null,
          }).returning({ id: batches.id });
          await tx.insert(stockMovements).values({
            productId, batchId: batch.id, warehouseId: openingWarehouse!.id, movementType: "adjustment_in", quantity: row.openingStock.toFixed(3),
            referenceType: "product_import", referenceId: productId, reason: "Opening stock imported from spreadsheet", actorId: actor.id,
          });
          openingStockCount++;
        }
      }
      const meta = await requestMeta();
      await tx.insert(auditLogs).values({
        actorId: actor.id, action: "product.bulk_import", entityType: "product_import", entityId: firstProductId,
        details: { productCount: rows.length, productsWithOpeningStock: openingStockCount, source: "spreadsheet" }, ipHash: sha256(meta.ip),
      });
      await tx.update(operationRequests).set({ entityType: "product_import", entityId: firstProductId }).where(eq(operationRequests.id, claim.id));
      return { duplicate: false as const };
    });
    revalidatePath("/products"); revalidatePath("/inventory"); revalidatePath("/dashboard");
    return { success: result.duplicate ? "This spreadsheet was already imported. No duplicate stock was added." : rows.length + " products imported successfully. Opening stock batches and stock history were recorded." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Import failed. No products were added." };
  }
}
