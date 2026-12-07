import { and, desc, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { branches, stores, storeStock, batches, products, stockTransfers, users, stockTransferItems, stockMovements } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { createBranchAction, createShopStoreAction, transferStockAction } from "@/lib/actions";
import { StoreTransferForm } from "@/components/store-transfer-form";
import { getLocale, t } from "@/i18n/server";
import { PageHeader } from "@/components/page-header";

export default async function StoresPage() {
  const actor = await requireUser();
  const locale = await getLocale();
  const db = getDb();
  const [branchRows, storeRows, balanceRows, batchRows, transferRows, movementRows] = await Promise.all([
    db.select().from(branches).where(eq(branches.active, true)).orderBy(branches.name),
    db.select().from(stores).where(eq(stores.active, true)).orderBy(stores.storeType, stores.name),
    db.select({ storeId: storeStock.storeId, quantity: sql<string>`COALESCE(SUM(${storeStock.quantity}), 0)`, productCount: sql<number>`COUNT(DISTINCT ${batches.productId})` })
      .from(storeStock).innerJoin(batches, eq(batches.id, storeStock.batchId)).innerJoin(products, eq(products.id, batches.productId))
      .where(and(gt(storeStock.quantity, "0"), eq(products.active, true))).groupBy(storeStock.storeId),
    db.select({ storeId: storeStock.storeId, batchId: batches.id, product: products.name, sku: products.sku, unit: products.baseUnit, batchNumber: batches.batchNumber, expiryDate: batches.expiryDate, quantity: storeStock.quantity })
      .from(storeStock).innerJoin(batches, eq(batches.id, storeStock.batchId)).innerJoin(products, eq(products.id, batches.productId))
      .where(and(gt(storeStock.quantity, "0"), eq(products.active, true))).orderBy(products.name, batches.expiryDate).limit(1000),
    db.select({ transfer: stockTransfers, staff: users.displayName, productName: products.name, unit: products.baseUnit, batchNumber: batches.batchNumber, quantityTotal: sql<string>`COALESCE(SUM(${stockTransferItems.quantity}), 0)` })
      .from(stockTransfers).innerJoin(users, eq(users.id, stockTransfers.createdBy)).leftJoin(stockTransferItems, eq(stockTransferItems.transferId, stockTransfers.id)).leftJoin(products, eq(products.id, stockTransferItems.productId)).leftJoin(batches, eq(batches.id, stockTransferItems.batchId))
      .groupBy(stockTransfers.id, users.displayName, products.name, products.baseUnit, batches.batchNumber).orderBy(desc(stockTransfers.createdAt)).limit(50),
    db.select({ movement: stockMovements, productName: products.name, sku: products.sku, unit: products.baseUnit, batchNumber: batches.batchNumber, staff: users.displayName })
      .from(stockMovements).innerJoin(products, eq(products.id, stockMovements.productId)).leftJoin(batches, eq(batches.id, stockMovements.batchId)).innerJoin(users, eq(users.id, stockMovements.actorId))
      .orderBy(desc(stockMovements.createdAt)).limit(150),
  ]);
  const balanceMap = new Map(balanceRows.map((row) => [row.storeId, row]));
  const storeMap = new Map(storeRows.map((store) => [store.id, store.name]));
  const mainStoreId = storeRows.find((store) => store.storeType === "main")?.id ?? "";
  const movementNames: Record<string, string> = {
    purchase: locale === "sw" ? "Mzigo umepokelewa" : "Stock received",
    transfer_in: locale === "sw" ? "Umeingia kwa uhamisho" : "Transfer received",
    transfer_out: locale === "sw" ? "Umetoka kwa uhamisho" : "Transfer sent",
    sale: locale === "sw" ? "Umetoka kwa mauzo" : "Sold",
    adjustment_in: locale === "sw" ? "Marekebisho + " : "Adjustment in",
    adjustment_out: locale === "sw" ? "Marekebisho - " : "Adjustment out",
    damage: locale === "sw" ? "Bidhaa imeharibika" : "Damaged",
    expiry: locale === "sw" ? "Imeisha muda" : "Expired",
    loss: locale === "sw" ? "Imepotea" : "Loss",
    exchange_in: locale === "sw" ? "Imeingia kwa exchange" : "Exchange in",
    exchange_out: locale === "sw" ? "Imetoka kwa exchange" : "Exchange out",
    void_sale: locale === "sw" ? "Mauzo yamefutwa" : "Sale voided",
  };
  const canManage = actor.role === "owner" || actor.role === "manager" || actor.role === "stock_attendant";
  return <>
    <PageHeader title={t(locale, "branchesStores")} description={t(locale, "manageBranchesStores")} />
    <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {storeRows.map((store) => {
        const balance = balanceMap.get(store.id);
        return <article key={store.id} className="card p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-forest-700">{store.storeType === "main" ? t(locale, "businessMainStore") : store.storeType === "shop" ? t(locale, "shop") : t(locale, "branchStore")}</p>
          <h2 className="mt-1 text-base font-extrabold text-slate-900">{store.name}</h2>
          <div className="mt-3 flex items-end justify-between gap-3"><div><p className="text-[11px] text-slate-500">{t(locale, "stockUnits")}</p><p className="text-xl font-extrabold text-slate-900">{Number(balance?.quantity ?? 0).toLocaleString()}</p></div><div className="text-right"><p className="text-[11px] text-slate-500">{t(locale, "productsCount")}</p><p className="text-lg font-bold text-slate-800">{balance?.productCount ?? 0}</p></div></div>
        </article>;
      })}
    </section>
    <div className="grid gap-5 xl:grid-cols-2">
      {actor.role === "owner" && <section className="card p-4 sm:p-5">
        <h2 className="section-title">{t(locale, "createBranch")}</h2><p className="section-subtitle">{t(locale, "autoStoreCreated")}</p>
        <form action={createBranchAction} className="mt-4 space-y-3">
          <div><label className="field-label">{t(locale, "branchName")}</label><input name="name" required minLength={2} maxLength={120} className="field" placeholder={locale === "sw" ? "Mfano: Tawi la Arusha" : "e.g. Arusha Branch"}/></div>
          <div><label className="field-label">{t(locale, "locationAddress")}</label><input name="location" maxLength={1000} className="field" placeholder={locale === "sw" ? "Mtaa, eneo au mji" : "Street, area or town"}/></div>
          <div><label className="field-label">{t(locale, "phoneOptional")}</label><input name="phone" maxLength={32} className="field" placeholder="+255..."/></div>
          <button className="min-h-11 rounded-xl bg-forest-700 px-4 py-2 text-xs font-bold text-white">{t(locale, "createBranchStore")}</button>
        </form>
        {branchRows.length > 0 && <div className="mt-5 border-t border-slate-100 pt-4"><h3 className="text-sm font-bold text-slate-800">{t(locale, "addShopStore")}</h3><form action={createShopStoreAction} className="mt-3 grid gap-3 sm:grid-cols-2"><div><label className="field-label">{t(locale, "branch")}</label><select name="branchId" className="field" required>{branchRows.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></div><div><label className="field-label">{t(locale, "shopName")}</label><input name="name" required minLength={2} maxLength={120} className="field" placeholder={locale === "sw" ? "Mfano: Duka la Kaunta 1" : "e.g. Counter Shop 1"}/></div><button className="min-h-11 rounded-xl border border-forest-200 px-4 py-2 text-xs font-bold text-forest-800 sm:col-span-2">{t(locale, "createShopStore")}</button></form></div>}
      </section>}
      {canManage && <section className="card p-4 sm:p-5">
        <h2 className="section-title">{t(locale, "transferStock")}</h2><p className="section-subtitle">{t(locale, "transferHelp")}</p>
        <StoreTransferForm
          locale={locale}
          defaultFromStoreId={mainStoreId}
          stores={storeRows.map((store) => ({ id: store.id, name: store.name }))}
          batches={batchRows.map((batch) => ({
            storeId: batch.storeId,
            batchId: batch.batchId,
            product: batch.product,
            sku: batch.sku,
            unit: batch.unit,
            batchNumber: batch.batchNumber,
            expiryDate: batch.expiryDate,
            quantity: batch.quantity,
          }))}
          action={transferStockAction}
        />
      </section>}
    </div>
    <section className="card mt-5 overflow-hidden">
      <div className="border-b border-slate-100 px-4 py-4"><h2 className="section-title">{t(locale, "transferHistory")}</h2><p className="section-subtitle">{t(locale, "transferHistoryHelp")}</p></div>
      {transferRows.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>{t(locale, "reference")}</th><th>{t(locale, "from")}</th><th>{t(locale, "to")}</th><th>{t(locale, "productBatch")}</th><th>{t(locale, "quantity")}</th><th>{t(locale, "recordedBy")}</th><th>{t(locale, "dateTime")}</th></tr></thead><tbody>{transferRows.map(({ transfer, staff, productName, unit, batchNumber, quantityTotal }) => <tr key={transfer.id}><td className="font-bold">{transfer.reference}</td><td>{storeMap.get(transfer.fromStoreId) ?? "—"}</td><td>{storeMap.get(transfer.toStoreId) ?? "—"}</td><td>{productName ?? "—"} · {batchNumber ?? "—"}</td><td>{Number(quantityTotal).toLocaleString()} {unit ?? ""}</td><td>{staff}</td><td>{new Date(transfer.createdAt).toLocaleString("en-TZ", { timeZone: "Africa/Dar_es_Salaam" })}</td></tr>)}</tbody></table></div> : <p className="px-4 py-10 text-center text-sm text-slate-500">{t(locale, "noTransfers")}</p>}
    </section>
    <section className="card mt-5 overflow-hidden">
      <div className="border-b border-slate-100 px-4 py-4"><h2 className="section-title">{locale === "sw" ? "Historia kamili ya mtiririko wa bidhaa" : "Complete stock movement history"}</h2><p className="section-subtitle">{locale === "sw" ? "Inaonyesha bidhaa zilizoingia, zilizotoka, zilizohamishwa, mauzo na marekebisho." : "Every receipt, transfer, sale and stock adjustment is recorded here."}</p></div>
      {movementRows.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>{locale === "sw" ? "Aina ya tukio" : "Movement"}</th><th>{locale === "sw" ? "Bidhaa / batch" : "Product / batch"}</th><th>{locale === "sw" ? "Stoo / mwelekeo" : "Store / route"}</th><th>{locale === "sw" ? "Kiasi" : "Quantity"}</th><th>{locale === "sw" ? "Sababu" : "Reason"}</th><th>{t(locale, "recordedBy")}</th><th>{t(locale, "dateTime")}</th></tr></thead><tbody>{movementRows.map(({ movement, productName, sku, unit, batchNumber, staff }) => {
        const isTransfer = movement.movementType === "transfer_in" || movement.movementType === "transfer_out";
        const route = isTransfer ? `${storeMap.get(movement.fromStoreId ?? "") ?? "—"} → ${storeMap.get(movement.toStoreId ?? "") ?? "—"}` : storeMap.get(movement.storeId ?? "") ?? "—";
        const quantity = Number(movement.quantity);
        return <tr key={movement.id}><td><span className={`badge ${movement.movementType === "purchase" || movement.movementType === "transfer_in" || movement.movementType === "adjustment_in" ? "badge-green" : movement.movementType === "damage" || movement.movementType === "expiry" || movement.movementType === "loss" ? "badge-red" : "badge-gray"}`}>{movementNames[movement.movementType] ?? movement.movementType.replaceAll("_", " ")}</span></td><td><strong>{productName}</strong><div className="text-[10px] text-slate-500">{sku} · {batchNumber ?? "—"}</div></td><td>{route}</td><td className={`font-bold tabular-nums ${quantity < 0 ? "text-red-700" : "text-emerald-700"}`}>{quantity > 0 ? "+" : ""}{Number(quantity).toLocaleString()} {unit}</td><td>{movement.reason ?? "—"}</td><td>{staff}</td><td>{new Date(movement.createdAt).toLocaleString("en-TZ", { timeZone: "Africa/Dar_es_Salaam" })}</td></tr>;
      })}</tbody></table></div> : <p className="px-4 py-10 text-center text-sm text-slate-500">{locale === "sw" ? "Bado hakuna mabadiliko ya bidhaa." : "No stock movements have been recorded yet."}</p>}
    </section>
    <section className="card mt-5 overflow-hidden">
      <div className="border-b border-slate-100 px-4 py-4"><h2 className="section-title">{t(locale, "branchDirectory")}</h2><p className="section-subtitle">{t(locale, "branchDirectoryHelp")}</p></div>
      {branchRows.length ? <div className="divide-y divide-slate-100">{branchRows.map((branch) => <div key={branch.id} className="flex flex-wrap justify-between gap-2 px-4 py-3"><div><p className="text-sm font-bold text-slate-800">{branch.name}</p><p className="text-xs text-slate-500">{branch.location || t(locale, "locationNotSet")} {branch.phone ? " · " + branch.phone : ""}</p></div><span className="badge badge-green">{t(locale, "active")}</span></div>)}</div> : <p className="px-4 py-10 text-center text-sm text-slate-500">{t(locale, "noBranches")}</p>}
    </section>
  </>;
}
