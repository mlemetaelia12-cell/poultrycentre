import Link from "next/link";
import { ArrowLeft, FileSpreadsheet } from "lucide-react";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, products } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { getLocale } from "@/i18n/server";
import { PageHeader } from "@/components/page-header";
import { BulkProductImport } from "@/components/bulk-product-import";

export default async function ProductImportPage() {
  // Allow authorized product managers to view and prepare an import on mobile.
  // The server action still requires full access before writing any stock or products.
  await requirePermission("products:write");
  const locale = await getLocale();
  const sw = locale === "sw";
  const db = getDb();
  const [categoryRows, productRows] = await Promise.all([
    db.select({ id: categories.id, name: categories.name }).from(categories).where(eq(categories.active, true)).orderBy(categories.name),
    db.select({ sku: products.sku, barcode: products.barcode }).from(products),
  ]);
  return <>
    <PageHeader title={sw ? "Ingiza bidhaa nyingi" : "Bulk product import"} description={sw ? "Pakia Excel au CSV yenye bidhaa nyingi kwa mara moja." : "Upload an Excel or CSV file to add many products at once."} action={<Link href="/products" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700"><ArrowLeft size={15}/> {sw ? "Rudi kwenye bidhaa" : "Back to products"}</Link>}/>
    <section className="card p-4 sm:p-6"><div className="mb-5 flex items-center gap-3"><span className="rounded-xl bg-forest-50 p-3 text-forest-700"><FileSpreadsheet size={22}/></span><div><h2 className="section-title">{sw ? "Pakia faili la bidhaa" : "Upload product file"}</h2><p className="section-subtitle">{sw ? "Hakiki taarifa zote kabla ya kuziingiza kwenye mfumo." : "Review every row before adding it to your inventory."}</p></div></div><BulkProductImport categories={categoryRows} existingSkus={productRows.map((item) => item.sku.toLowerCase())} existingBarcodes={productRows.map((item) => (item.barcode ?? "").toLowerCase()).filter(Boolean)}/></section>
  </>;
}
