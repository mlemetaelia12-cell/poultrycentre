import Link from "next/link";
import { and, desc, eq, gte, gt, sql } from "drizzle-orm";
import { Archive, Package, Plus, Warehouse } from "lucide-react";
import { getDb } from "@/db";
import { batches, categories, products, unitConversions, storeStock } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { ProductCreateForm } from "@/components/product-create-form";
import { money, number, todayDateTz } from "@/lib/format";
import { requireUser } from "@/lib/auth";
import { setProductActiveAction, updateProductPricingAction } from "@/lib/actions";
import { getLocale } from "@/i18n/server";
import { getStoreWorkspace } from "@/lib/store-workspace";

export default async function ProductsPage({ searchParams }: { searchParams?: Promise<{ filter?: string }> }) {
  const actor = await requireUser();
  const locale = await getLocale();
  const sw = locale === "sw";
  const canManageProducts = actor.role === "owner" || actor.role === "manager";
  const canViewPrices = actor.role !== "stock_attendant";
  const params = searchParams ? await searchParams : undefined;
  const archivedOnly = params?.filter === "archived";
  const lowStockOnly = params?.filter === "low-stock";
  const { activeStore } = await getStoreWorkspace(actor);
  const db = getDb();

  const [categoryRows, productRows, conversionRows, stockRows, batchRows] = await Promise.all([
    db.select({ id: categories.id, name: categories.name }).from(categories).where(eq(categories.active, true)).orderBy(categories.name),
    db.select({ product: products, category: categories.name }).from(products).leftJoin(categories, eq(products.categoryId, categories.id)).where(eq(products.active, !archivedOnly)).orderBy(desc(products.createdAt)).limit(300),
    db.select({ productId: unitConversions.productId, unitName: unitConversions.unitName, baseQuantity: unitConversions.baseQuantity }).from(unitConversions),
    activeStore ? db.select({ productId: batches.productId, quantity: sql<string>`COALESCE(SUM(${storeStock.quantity}), 0)`, nextExpiry: sql<string | null>`MIN(${batches.expiryDate})` })
      .from(storeStock).innerJoin(batches, eq(storeStock.batchId, batches.id))
      .where(and(eq(storeStock.storeId, activeStore.id), gte(batches.expiryDate, todayDateTz()), gt(storeStock.quantity, "0"))).groupBy(batches.productId) : Promise.resolve([]),
    activeStore ? db.select({ productId: batches.productId, batchNumber: batches.batchNumber, expiryDate: batches.expiryDate, quantity: storeStock.quantity })
      .from(storeStock).innerJoin(batches, eq(storeStock.batchId, batches.id))
      .where(and(eq(storeStock.storeId, activeStore.id), gt(storeStock.quantity, "0"))).orderBy(batches.expiryDate).limit(2000) : Promise.resolve([]),
  ]);

  const stockMap = new Map(stockRows.map((row) => [row.productId, { quantity: Number(row.quantity), nextExpiry: row.nextExpiry }]));
  const batchMap = new Map<string, Array<{ batchNumber: string; expiryDate: string; quantity: string }>>();
  for (const batch of batchRows) batchMap.set(batch.productId, [...(batchMap.get(batch.productId) ?? []), batch]);
  const conversionMap = new Map<string, string[]>();
  for (const item of conversionRows) conversionMap.set(item.productId, [...(conversionMap.get(item.productId) ?? []), `${item.unitName} = ${number(item.baseQuantity, 3)}`]);
  const visibleProducts = lowStockOnly
    ? productRows.filter(({ product }) => (stockMap.get(product.id)?.quantity ?? 0) <= Number(product.reorderLevel))
    : productRows;

  return <>
    <PageHeader title={sw ? "Bidhaa na stoo" : "Products & stock"} description={sw ? "Dhibiti bidhaa na kiasi cha stoo uliyochagua." : "Manage product records and stock in the selected store workspace."}
      action={<div className="flex flex-wrap gap-2">{canManageProducts && <Link href="/products/import" className="inline-flex min-h-10 items-center rounded-xl border border-forest-200 bg-white px-3 text-xs font-bold text-forest-800">{sw ? "Ingiza nyingi" : "Bulk import"}</Link>}<Link href="/purchases" className="inline-flex min-h-10 items-center rounded-xl bg-forest-700 px-3 text-xs font-bold text-white">{sw ? "Pokea stoo kuu" : "Receive into Main Store"}</Link></div>} />

    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3">
      <div className="flex min-w-0 items-center gap-2"><Warehouse size={17} className="shrink-0 text-forest-700" /><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-forest-700">{sw ? "Workspace ya sasa" : "Current store workspace"}</p><p className="truncate text-sm font-extrabold text-slate-800">{activeStore?.name ?? (sw ? "Hakuna stoo" : "No store selected")}</p></div></div>
      <div className="flex flex-wrap gap-2"><Link href="/products" className={`rounded-lg px-3 py-2 text-[11px] font-bold ${!archivedOnly && !lowStockOnly ? "bg-forest-700 text-white" : "bg-white text-slate-600"}`}>{sw ? "Zinazotumika" : "Active"}</Link><Link href="/products?filter=low-stock" className={`rounded-lg px-3 py-2 text-[11px] font-bold ${lowStockOnly ? "bg-forest-700 text-white" : "bg-white text-slate-600"}`}>{sw ? "Stoo ndogo" : "Low stock"}</Link><Link href="/products?filter=archived" className={`rounded-lg px-3 py-2 text-[11px] font-bold ${archivedOnly ? "bg-forest-700 text-white" : "bg-white text-slate-600"}`}><Archive size={12} className="mr-1 inline" />{sw ? "Zilizohifadhiwa" : "Archived"}</Link></div>
    </div>

    {canManageProducts && !archivedOnly && <details className="card mb-5 p-4 sm:p-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3"><span className="flex min-w-0 items-center gap-3"><span className="rounded-xl bg-forest-50 p-2 text-forest-700"><Plus size={18} /></span><span><span className="block text-sm font-extrabold text-slate-800">{sw ? "Sajili bidhaa mpya" : "Register a new product"}</span><span className="mt-0.5 block text-xs text-slate-500">{sw ? "Weka jina, kipimo na bei kabla ya kupokea mzigo." : "Set product details and prices before receiving stock."}</span></span></span><span className="text-xs font-bold text-forest-700">{sw ? "Fungua" : "Open form"}</span></summary>
      <div className="mt-4 border-t border-slate-100 pt-4"><ProductCreateForm categories={categoryRows} locale={locale} /></div>
    </details>}

    <div className="mb-3 flex items-center justify-between gap-3"><h2 className="section-title">{lowStockOnly ? (sw ? "Bidhaa zenye stoo ndogo" : "Low-stock products") : archivedOnly ? (sw ? "Bidhaa zilizohifadhiwa" : "Archived products") : (sw ? "Bidhaa za stoo hii" : "Products in this workspace")} <span className="text-sm font-semibold text-slate-400">({visibleProducts.length})</span></h2><span className="text-[11px] text-slate-500">{sw ? "Kipimo: stoo hii pekee" : "Quantities: selected store only"}</span></div>

    {visibleProducts.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {visibleProducts.map(({ product, category }) => {
        const stock = stockMap.get(product.id)?.quantity ?? 0;
        const batchesForProduct = batchMap.get(product.id) ?? [];
        return <article key={product.id} className="card min-w-0 p-4">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="break-words text-sm font-extrabold text-slate-900">{product.name}</h3><p className="mt-1 text-[10px] text-slate-500">{product.sku}{product.barcode ? " · " + product.barcode : ""}</p></div><span className={`badge shrink-0 ${product.active ? "badge-green" : "badge-gray"}`}>{product.active ? (sw ? "Hai" : "Active") : (sw ? "Imehifadhiwa" : "Archived")}</span></div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] font-semibold text-slate-500">{sw ? "Stoo iliyopo" : "Available here"}</p><p className="mt-1 text-xl font-black tabular-nums text-slate-900">{number(stock, 3)} <span className="text-xs font-semibold">{product.baseUnit}</span></p></div>
            {canViewPrices && <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] font-semibold text-slate-500">{sw ? "Bei ya rejareja" : "Retail price"}</p><p className="mt-1 text-base font-extrabold text-slate-900">{money(product.retailPrice)}</p></div>}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500"><span>{category ?? (sw ? "Bila kundi" : "Uncategorised")}</span><span>{batchesForProduct.length} {sw ? "mafungu" : "batches"}{stockMap.get(product.id)?.nextExpiry ? " · Exp " + stockMap.get(product.id)?.nextExpiry : ""}</span></div>
          <details className="mt-3 border-t border-slate-100 pt-3">
            <summary className="cursor-pointer text-xs font-bold text-forest-700">{sw ? "Taarifa zaidi na usimamizi" : "Details & manage"}</summary>
            <div className="mt-3 space-y-3">
              <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{sw ? "Mafungu na tarehe" : "Batches & expiry"}</p>{batchesForProduct.length ? batchesForProduct.map((batch,index) => <p key={index} className="mt-1 text-xs text-slate-600">{batch.batchNumber} · {number(batch.quantity,3)} {product.baseUnit} · {batch.expiryDate}</p>) : <p className="mt-1 text-xs text-slate-400">{sw ? "Hakuna stoo hapa" : "No stock in this store"}</p>}</div>
              {canViewPrices && <p className="text-xs text-slate-600">{sw ? "Bei ya jumla" : "Wholesale"}: <strong>{money(product.wholesalePrice)}</strong> · {sw ? "Gharama" : "Buying"}: <strong>{money(product.buyingPrice)}</strong></p>}
              <p className="text-[10px] text-slate-500">{(conversionMap.get(product.id) ?? []).join(" · ") || (sw ? "Kipimo cha msingi pekee" : "Base unit only")}</p>
              {canManageProducts && <form action={updateProductPricingAction} className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3">
                <input type="hidden" name="productId" value={product.id} />
                <label className="text-[10px] font-semibold">{sw ? "Gharama" : "Buying"}<input name="buyingPrice" type="number" min="0" step="0.01" defaultValue={product.buyingPrice} className="field mt-1" /></label>
                <label className="text-[10px] font-semibold">{sw ? "Rejareja" : "Retail"}<input name="retailPrice" type="number" min="0" step="0.01" defaultValue={product.retailPrice} className="field mt-1" /></label>
                <label className="text-[10px] font-semibold">{sw ? "Jumla" : "Wholesale"}<input name="wholesalePrice" type="number" min="0" step="0.01" defaultValue={product.wholesalePrice} className="field mt-1" /></label>
                <label className="text-[10px] font-semibold">{sw ? "Bei ya chini" : "Minimum price"}<input name="minimumPrice" type="number" min="0" step="0.01" defaultValue={product.minimumPrice} className="field mt-1" /></label>
                <label className="col-span-2 text-[10px] font-semibold">{sw ? "Kiwango cha kuagiza" : "Reorder level"}<input name="reorderLevel" type="number" min="0" step="0.001" defaultValue={product.reorderLevel} className="field mt-1" /></label>
                <button className="col-span-2 min-h-10 rounded-lg bg-forest-700 px-3 text-xs font-bold text-white">{sw ? "Hifadhi bei" : "Save prices"}</button>
              </form>}
              {canManageProducts && <form action={setProductActiveAction}><input type="hidden" name="productId" value={product.id} /><input type="hidden" name="active" value={String(!product.active)} /><button className={`text-xs font-bold ${product.active ? "text-red-600" : "text-forest-700"}`}>{product.active ? (sw ? "Hifadhi / zima bidhaa" : "Archive product") : (sw ? "Washa bidhaa" : "Reactivate product")}</button></form>}
            </div>
          </details>
        </article>;
      })}
    </div> : <div className="card py-14 text-center"><Package className="mx-auto text-slate-300" size={30} /><p className="mt-3 text-sm font-bold text-slate-700">{sw ? "Hakuna bidhaa kwenye orodha hii." : "No products found in this list."}</p><p className="mt-1 text-xs text-slate-500">{sw ? "Sajili bidhaa mpya au badili kichujio." : "Register a product or change the filter."}</p></div>}
  </>;
}
