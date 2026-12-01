import Link from "next/link";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { Search, Package, Users, ReceiptText } from "lucide-react";
import { getDb } from "@/db";
import { customers, products, sales } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getLocale } from "@/i18n/server";
import { money, dateTime } from "@/lib/format";
import { PageHeader } from "@/components/page-header";

export default async function GlobalSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const locale = await getLocale();
  const sw = locale === "sw";
  const params = await searchParams;
  const query = (params.q ?? "").trim().slice(0, 80);
  const db = getDb();
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const [productRows, customerRows, saleRows] = query.length >= 2 ? await Promise.all([
    hasPermission(user.role, "products:read") ? db.select({ id: products.id, name: products.name, sku: products.sku, barcode: products.barcode, retailPrice: products.retailPrice }).from(products).where(or(ilike(products.name, pattern), ilike(products.sku, pattern), ilike(products.barcode, pattern))).orderBy(products.name).limit(8) : [],
    hasPermission(user.role, "customers:read") ? db.select({ id: customers.id, name: customers.name, phone: customers.phone }).from(customers).where(or(ilike(customers.name, pattern), ilike(customers.phone, pattern))).orderBy(customers.name).limit(8) : [],
    hasPermission(user.role, "sales:read") ? db.select({ id: sales.id, receiptNumber: sales.receiptNumber, total: sales.total, status: sales.status, createdAt: sales.createdAt }).from(sales).where(user.role === "cashier" ? and(ilike(sales.receiptNumber, pattern), eq(sales.createdBy, user.id)) : ilike(sales.receiptNumber, pattern)).orderBy(desc(sales.createdAt)).limit(8) : [],
  ]) : [[], [], []];
  const total = productRows.length + customerRows.length + saleRows.length;

  return <>
    <PageHeader title={sw ? "Tafuta kwenye mfumo" : "Global search"} description={sw ? "Tafuta bidhaa, wateja au risiti sehemu moja." : "Find products, customers and receipts from one place."}/>
    <form action="/search" className="card mb-5 flex gap-2 p-3 sm:p-4">
      <div className="relative min-w-0 flex-1"><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input autoFocus name="q" defaultValue={query} className="field pl-10" placeholder={sw ? "Jina, SKU, simu au namba ya risiti..." : "Name, SKU, phone or receipt number..."}/></div>
      <button className="rounded-xl bg-forest-700 px-4 text-xs font-bold text-white">{sw ? "Tafuta" : "Search"}</button>
    </form>
    {query.length < 2 ? <p className="card p-8 text-center text-sm text-slate-500">{sw ? "Andika angalau herufi 2 ili kutafuta." : "Enter at least 2 characters to search."}</p> : <>
      <p className="mb-4 text-xs text-slate-500">{sw ? `Matokeo ${total} kwa “${query}”` : `${total} results for “${query}”`}</p>
      <div className="grid gap-5 xl:grid-cols-3">
        <section className="card overflow-hidden"><div className="flex items-center gap-2 border-b border-slate-100 p-4"><Package size={17} className="text-forest-700"/><h2 className="section-title">{sw ? "Bidhaa" : "Products"} ({productRows.length})</h2></div>
          {productRows.length ? <div className="divide-y divide-slate-100">{productRows.map((p) => <Link key={p.id} href="/products" className="block p-4 hover:bg-slate-50"><p className="text-sm font-bold text-slate-800">{p.name}</p><p className="mt-1 text-[11px] text-slate-500">{p.sku}{p.barcode ? ` · ${p.barcode}` : ""}</p><p className="mt-1 text-xs font-semibold text-forest-700">{money(Number(p.retailPrice))}</p></Link>)}</div> : <p className="p-5 text-xs text-slate-500">{sw ? "Hakuna bidhaa." : "No products found."}</p>}
        </section>
        <section className="card overflow-hidden"><div className="flex items-center gap-2 border-b border-slate-100 p-4"><Users size={17} className="text-forest-700"/><h2 className="section-title">{sw ? "Wateja" : "Customers"} ({customerRows.length})</h2></div>
          {customerRows.length ? <div className="divide-y divide-slate-100">{customerRows.map((c) => <Link key={c.id} href="/customers" className="block p-4 hover:bg-slate-50"><p className="text-sm font-bold text-slate-800">{c.name}</p><p className="mt-1 text-[11px] text-slate-500">{c.phone ?? (sw ? "Hakuna simu" : "No phone number")}</p></Link>)}</div> : <p className="p-5 text-xs text-slate-500">{sw ? "Hakuna wateja." : "No customers found."}</p>}
        </section>
        <section className="card overflow-hidden"><div className="flex items-center gap-2 border-b border-slate-100 p-4"><ReceiptText size={17} className="text-forest-700"/><h2 className="section-title">{sw ? "Risiti / mauzo" : "Receipts / sales"} ({saleRows.length})</h2></div>
          {saleRows.length ? <div className="divide-y divide-slate-100">{saleRows.map((s) => <Link key={s.id} href={`/receipts/${s.id}`} className="block p-4 hover:bg-slate-50"><p className="text-sm font-bold text-slate-800">{s.receiptNumber}</p><p className="mt-1 text-[11px] text-slate-500">{dateTime(s.createdAt)} · {s.status}</p><p className="mt-1 text-xs font-semibold text-forest-700">{money(Number(s.total))}</p></Link>)}</div> : <p className="p-5 text-xs text-slate-500">{sw ? "Hakuna risiti." : "No receipts found."}</p>}
        </section>
      </div>
    </>}
  </>;
}
