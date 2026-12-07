import { and, desc, eq, gte, gt, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { getDb } from "@/db";
import { batches, customers, products, sales, saleItems, unitConversions, draftOrders, draftOrderItems, stores, storeStock } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { PosForm } from "@/components/pos-form";
import { dateTime, money } from "@/lib/format";
import { requireUser } from "@/lib/auth";
import { getLocale } from "@/i18n/server";
import { getStoreWorkspace } from "@/lib/store-workspace";
import { todayDateTz } from "@/lib/format";

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ draftId?: string }> }) {
  const db = getDb();
  const actor = await requireUser();
  const locale = await getLocale();
  const { activeStore } = await getStoreWorkspace(actor);
  const popularSince = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const availableRows = activeStore ? await db.selectDistinct({ productId: batches.productId }).from(storeStock).innerJoin(batches, eq(storeStock.batchId, batches.id))
    .where(and(eq(storeStock.storeId, activeStore.id), gt(storeStock.quantity, "0"), gte(batches.expiryDate, todayDateTz()))) : [];
  const availableProductIds = availableRows.map((row) => row.productId);
  const productCondition = activeStore ? and(eq(products.active, true), inArray(products.id, availableProductIds)) : eq(products.active, false);
  const [productRows, conversionRows, customerRows, saleRows, popularRows, storeRows] = await Promise.all([
    db.select().from(products).where(productCondition).orderBy(products.name),
    db.select().from(unitConversions),
    db.select({ id: customers.id, name: customers.name, phone: customers.phone, creditLimit: customers.creditLimit }).from(customers).where(eq(customers.active, true)).orderBy(customers.name),
    db.select({ sale: sales, customer: customers.name }).from(sales).leftJoin(customers, eq(sales.customerId, customers.id)).where(and(activeStore ? eq(sales.storeId, activeStore.id) : eq(sales.storeId, ""), actor.role === "cashier" ? eq(sales.createdBy, actor.id) : undefined)).orderBy(desc(sales.createdAt)).limit(5),
    db.select({ productId: saleItems.productId, units: sql<string>`SUM(${saleItems.baseQuantity})` }).from(saleItems).innerJoin(sales, eq(sales.id, saleItems.saleId)).where(and(gte(sales.createdAt, popularSince), activeStore ? eq(sales.storeId, activeStore.id) : eq(sales.storeId, ""), sql`${sales.status} <> 'void'`)).groupBy(saleItems.productId).orderBy(desc(sql`SUM(${saleItems.baseQuantity})`)).limit(6),
    db.select({ id: stores.id, name: stores.name, storeType: stores.storeType }).from(stores).where(eq(stores.active, true)).orderBy(stores.storeType, stores.name),
  ]);
  const { draftId } = await searchParams;
  const validDraftId = draftId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(draftId)
    ? draftId
    : undefined;

  const draftRows = validDraftId
    ? await db.select().from(draftOrders).where(
        and(eq(draftOrders.id, validDraftId), eq(draftOrders.status, "draft"))
      ).limit(1)
    : [];

  const draft = draftRows[0] &&
    (actor.role !== "cashier" || draftRows[0].createdBy === actor.id)
      ? draftRows[0]
      : null;

  const draftItems = draft
    ? await db.select().from(draftOrderItems).where(eq(draftOrderItems.draftOrderId, draft.id))
    : [];

  const initialDraft = draft ? {
    id: draft.id,
    customerId: draft.customerId,
    saleType: draft.saleType === "wholesale" ? "wholesale" as const : "retail" as const,
    discount: draft.discount,
    notes: draft.notes ?? "",
    items: draftItems.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      unitName: item.unitName,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
      baseQuantity: Number(item.baseQuantity),
    })),
  } : undefined;
  const popularity = new Map<string, number>(popularRows.map((row, index) => [row.productId, index + 1] as const));
  const productsForPos = [...productRows].sort((a, b) => (popularity.get(a.id) ?? 999) - (popularity.get(b.id) ?? 999)).map((product) => ({
    id: product.id, popularRank: popularity.get(product.id), sku: product.sku, barcode: product.barcode, name: product.name, baseUnit: product.baseUnit, retailPrice: product.retailPrice,
    wholesalePrice: product.wholesalePrice, minimumPrice: product.minimumPrice,
    units: conversionRows.filter((row) => row.productId === product.id).map((row) => ({ unitName: row.unitName, barcode: row.barcode, baseQuantity: row.baseQuantity, retailPrice: row.retailPrice, wholesalePrice: row.wholesalePrice })),
  }));
  const allowedStores = activeStore ? storeRows.filter((store) => store.id === activeStore.id) : [];
  const sw = locale === "sw";
  return <>
    <PageHeader title={sw ? "Uza bidhaa" : "Sell products"} description={sw ? "Ongeza bidhaa zote za mteja, weka punguzo na kamilisha malipo." : "Add every item in the customer's order, apply an approved discount and complete payment."} action={<div className="flex flex-wrap gap-2"><Link href="/sales/drafts" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">{sw ? "Oda zilizohifadhiwa" : "Draft Orders"}</Link><Link href="/sales/history" className="rounded-xl border border-forest-200 bg-white px-4 py-2.5 text-xs font-semibold text-forest-700">{sw ? "Historia ya mauzo" : "Sales history"}</Link>{(actor.role === "owner" || actor.role === "manager") && <Link href="/daily-report" className="rounded-xl bg-forest-700 px-4 py-2.5 text-xs font-semibold text-white">{sw ? "Ripoti ya siku PDF" : "Daily PDF report"}</Link>}</div>} />
    <PosForm products={productsForPos} customers={customerRows} stores={allowedStores} locale={locale} role={actor.role} initialDraft={initialDraft} />
    <section className="mt-7">
      <div className="mb-3 flex items-center justify-between gap-3"><h2 className="section-title">{sw ? "Mauzo ya karibuni" : "Recent sales"}</h2><Link href="/sales/history" className="text-xs font-bold text-forest-700">{sw ? "Angalia yote" : "View all"} →</Link></div>
      {saleRows.length ? <div className="card divide-y divide-slate-100">{saleRows.map(({ sale, customer }) => <div key={sale.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><p className="break-all text-sm font-extrabold text-slate-800">{sale.receiptNumber}</p><p className="mt-1 text-[11px] text-slate-500">{dateTime(sale.createdAt)} · {customer ?? (sw ? "Mteja wa kawaida" : "Walk-in customer")}</p></div><div className="flex items-center gap-4"><div className="text-right"><p className="text-sm font-extrabold text-slate-800">{money(sale.total)}</p><p className="text-[10px] text-slate-500">{sw ? "Jumla" : "Total"}</p></div><Link href={`/receipts/${sale.id}`} className="rounded-lg border border-forest-200 px-3 py-2 text-xs font-bold text-forest-700">{sw ? "Risiti" : "Receipt"}</Link></div></div>)}</div> : <p className="card px-4 py-10 text-center text-sm text-slate-500">{sw ? "Hakuna mauzo bado." : "No sales recorded yet."}</p>}
    </section>
  </>;
}


