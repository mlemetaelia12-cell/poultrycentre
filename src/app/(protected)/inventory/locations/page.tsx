import { and, asc, desc, eq, gt, gte, inArray, sql } from "drizzle-orm";
import { ArrowLeftRight, Boxes, Warehouse as WarehouseIcon } from "lucide-react";
import Link from "next/link";
import { getDb } from "@/db";
import { batches, products, stockTransferItems, stockTransfers, users, warehouses } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { DataTable } from "@/components/data-table";
import { PageHeader } from "@/components/page-header";
import { createWarehouseAction, transferStockAction } from "@/lib/actions";
import { money, number, todayDateTz } from "@/lib/format";
import { requireUser } from "@/lib/auth";
import { getLocale } from "@/i18n/server";

export default async function InventoryLocationsPage() {
  const actor = await requireUser();
  const locale = await getLocale();
  const sw = locale === "sw";
  const db = getDb();
  const [locationRows, sourceRows, transferRows] = await Promise.all([
    db.select({
      id: warehouses.id,
      name: warehouses.name,
      code: warehouses.code,
      locationType: warehouses.locationType,
      address: warehouses.address,
      isDefault: warehouses.isDefault,
      productCount: sql<number>`COUNT(DISTINCT CASE WHEN ${batches.quantityRemaining} > 0 THEN ${batches.productId} END)`,
      units: sql<string>`COALESCE(SUM(${batches.quantityRemaining}), 0)`,
      stockValue: sql<string>`COALESCE(SUM(${batches.quantityRemaining} * ${batches.unitCost}), 0)`,
    }).from(warehouses).leftJoin(batches, eq(batches.warehouseId, warehouses.id))
      .where(eq(warehouses.active, true))
      .groupBy(warehouses.id).orderBy(asc(warehouses.locationType), asc(warehouses.name)),
    db.select({
      batch: batches,
      productName: products.name,
      sku: products.sku,
      locationName: warehouses.name,
    }).from(batches).innerJoin(products, eq(products.id, batches.productId))
      .innerJoin(warehouses, eq(warehouses.id, batches.warehouseId))
      .where(and(
        gt(batches.quantityRemaining, "0"),
        gte(batches.expiryDate, todayDateTz()),
        eq(products.active, true),
        eq(warehouses.active, true),
      )).orderBy(asc(batches.expiryDate), asc(products.name)).limit(1000),
    db.select({ transfer: stockTransfers, staff: users.displayName })
      .from(stockTransfers).innerJoin(users, eq(users.id, stockTransfers.createdBy))
      .orderBy(desc(stockTransfers.createdAt)).limit(50),
  ]);
  const transferIds = transferRows.map((row) => row.transfer.id);
  const transferItems = transferIds.length
    ? await db.select({ item: stockTransferItems, productName: products.name })
        .from(stockTransferItems).innerJoin(products, eq(products.id, stockTransferItems.productId))
        .where(inArray(stockTransferItems.transferId, transferIds))
    : [];
  const itemsByTransfer = new Map<string, typeof transferItems>();
  for (const item of transferItems) itemsByTransfer.set(item.item.transferId, [...(itemsByTransfer.get(item.item.transferId) ?? []), item]);
  const locationMap = new Map(locationRows.map((location) => [location.id, location.name]));
  const canManageLocations = actor.role === "owner" || actor.role === "manager";

  return <>
    <PageHeader
      title={sw ? "Warehouse & shop locations" : "Warehouse & shop locations"}
      description={sw ? "Pokea bidhaa warehouse, kisha hamisha kwenda shop. Kila transfer huhifadhi batch number, expiry, gharama na historia ya chanzo na mwisho." : "Receive stock into a warehouse, then transfer it to a shop before selling. Every transfer retains batch number, expiry, cost, source and destination history."}
      action={<Link href="/inventory" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700"><Boxes size={15} />{sw ? "Rudi Inventory" : "Back to inventory"}</Link>}
    />

    <section className="mb-5">
      <div className="mb-3 flex items-center gap-2"><WarehouseIcon size={18} className="text-forest-700" /><h2 className="section-title">{sw ? "Muhtasari wa locations" : "Location balances"}</h2></div>
      <DataTable
        headers={sw ? ["Location", "Aina", "Bidhaa zenye stock", "Units", "Thamani ya stock", "Code"] : ["Location", "Type", "Products in stock", "Units", "Stock value", "Code"]}
        rows={locationRows.map((location) => [
          <span key={location.id} className="font-semibold">{location.name}{location.isDefault ? <span className="ml-2 badge badge-green">{sw ? "Default" : "Default"}</span> : null}</span>,
          <span key={location.id + "-type"} className="badge badge-gray">{location.locationType === "warehouse" ? (sw ? "Warehouse" : "Warehouse") : (sw ? "Duka" : "Shop")}</span>,
          Number(location.productCount).toLocaleString(),
          number(Number(location.units), 3),
          money(location.stockValue),
          location.code,
        ])}
      />
    </section>

    {canManageLocations && <section className="card mb-5 p-4 sm:p-6">
      <div className="mb-3"><h2 className="section-title">{sw ? "Tengeneza warehouse au shop" : "Create a warehouse or shop"}</h2><p className="section-subtitle">{sw ? "Unaweza kuwa na warehouse na shops nyingi. Main Warehouse na Main Shop vimewekwa tayari." : "Create multiple warehouse and shop locations. Main Warehouse and Main Shop are already available."}</p></div>
      <ActionForm action={createWarehouseAction} submitLabel={sw ? "Tengeneza location" : "Create location"} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <div><label className="field-label">{sw ? "Jina la location *" : "Location name *"}</label><input name="name" required minLength={2} maxLength={120} className="field" placeholder={sw ? "Mfano: Warehouse ya Arusha" : "e.g. Arusha Warehouse"} /></div>
        <div><label className="field-label">{sw ? "Aina ya location *" : "Location type *"}</label><select name="locationType" required className="field" defaultValue="warehouse"><option value="warehouse">{sw ? "Warehouse / stoo kuu" : "Warehouse"}</option><option value="shop">{sw ? "Shop / duka la kuuza" : "Shop / selling location"}</option></select></div>
        <div><label className="field-label">{sw ? "Anuani (hiari)" : "Address (optional)"}</label><input name="address" maxLength={500} className="field" /></div>
      </ActionForm>
    </section>}

    <section className="card mb-5 p-4 sm:p-6">
      <div className="mb-3 flex items-center gap-2"><ArrowLeftRight size={18} className="text-forest-700" /><div><h2 className="section-title">{sw ? "Hamisha stock" : "Transfer stock"}</h2><p className="section-subtitle">{sw ? "Chagua batch kutoka location yenye stock, kisha chagua shop au warehouse ya kupokea. Batch mpya itaundwa mwisho ikiwa na batch number ileile." : "Choose a sellable source batch and a destination shop or warehouse. A matching destination batch is created with the same batch number."}</p></div></div>
      <ActionForm action={transferStockAction} idempotency submitLabel={sw ? "Thibitisha transfer" : "Complete stock transfer"} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <div className="sm:col-span-2"><label className="field-label">{sw ? "Batch ya kuhamisha *" : "Source batch *"}</label><select name="sourceBatchId" required defaultValue="" className="field"><option value="" disabled>{sw ? "Chagua batch yenye stock" : "Select a batch with available stock"}</option>{sourceRows.map(({ batch, productName, sku, locationName }) => <option key={batch.id} value={batch.id}>{productName} ({sku}) · {batch.batchNumber} · {locationName} · {number(Number(batch.quantityRemaining), 3)} · Exp {batch.expiryDate}</option>)}</select></div>
        <div><label className="field-label">{sw ? "Location ya kupokea *" : "Destination location *"}</label><select name="destinationWarehouseId" required defaultValue="" className="field"><option value="" disabled>{sw ? "Chagua location" : "Select destination"}</option>{locationRows.map((location) => <option key={location.id} value={location.id}>{location.name} · {location.locationType}</option>)}</select></div>
        <div><label className="field-label">{sw ? "Kiasi cha kuhamisha *" : "Quantity to transfer *"}</label><input name="quantity" required type="number" min="0.001" step="0.001" className="field" /></div>
        <div className="sm:col-span-2 xl:col-span-2"><label className="field-label">{sw ? "Sababu / maelezo ya transfer *" : "Transfer reason / note *"}</label><input name="reason" required minLength={5} maxLength={500} className="field" placeholder={sw ? "Mfano: Kujaza stock ya Main Shop" : "e.g. Replenish Main Shop stock"} /></div>
      </ActionForm>
      {!sourceRows.length && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{sw ? "Hakuna batch inayoweza kuhamishwa kwa sasa. Pokea manunuzi kwanza kwenye warehouse." : "There are no sellable batches to transfer yet. Receive stock into a warehouse first."}</p>}
    </section>

    <section className="card p-4 sm:p-5">
      <h2 className="section-title mb-3">{sw ? "Historia ya transfers" : "Stock transfer history"}</h2>
      <DataTable
        headers={sw ? ["Transfer", "Tarehe", "Kutoka", "Kwenda", "Bidhaa", "Batch", "Kiasi", "Aliyehamisha", "Sababu"] : ["Transfer", "Date", "From", "To", "Product", "Batch", "Quantity", "Transferred by", "Reason"]}
        rows={transferRows.flatMap(({ transfer, staff }) => (itemsByTransfer.get(transfer.id) ?? []).map(({ item, productName }) => [
          <span key={item.id} className="font-semibold">{transfer.transferNumber}</span>,
          transfer.createdAt.toLocaleString(sw ? "sw-TZ" : "en-TZ", { timeZone: "Africa/Dar_es_Salaam" }),
          locationMap.get(transfer.sourceWarehouseId) ?? "—",
          locationMap.get(transfer.destinationWarehouseId) ?? "—",
          productName,
          item.batchNumber,
          number(Number(item.quantity), 3),
          staff,
          transfer.reason,
        ]))}
      />
      {!transferRows.length && <p className="py-6 text-center text-sm text-slate-400">{sw ? "Bado hakuna transfer zilizorekodiwa." : "No stock transfers have been recorded yet."}</p>}
    </section>
  </>;
}
