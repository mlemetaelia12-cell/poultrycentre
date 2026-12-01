import Link from "next/link";
import { and, count, eq, gt, sql } from "drizzle-orm";
import { CheckCircle2, Circle, ClipboardCheck, ArrowRight, AlertCircle } from "lucide-react";
import { getDb } from "@/db";
import { batches, businessSettings, categories, products, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getLocale } from "@/i18n/server";
import { PageHeader } from "@/components/page-header";

export default async function BusinessReadinessPage() {
  const actor = await requireUser();
  if (actor.role !== "owner" && actor.role !== "manager") {
    return <div className="card p-6 text-sm text-slate-600">This checklist is available to the business owner and manager.</div>;
  }

  const db = getDb();
  const locale = await getLocale();
  const sw = locale === "sw";
  const [settingsRows, productCountRows, pricedProductRows, categoryRows, stockRows, cashierRows] = await Promise.all([
    db.select().from(businessSettings).limit(1),
    db.select({ total: count() }).from(products).where(eq(products.active, true)),
    db.select({ total: count() }).from(products).where(and(eq(products.active, true), gt(products.retailPrice, "0"))),
    db.select({ total: count() }).from(categories).where(eq(categories.active, true)),
    db.select({ total: count(), quantity: sql<string>`COALESCE(SUM(${batches.quantityRemaining}), 0)` }).from(batches).innerJoin(products, eq(batches.productId, products.id)).where(and(eq(products.active, true), gt(batches.quantityRemaining, "0"))),
    db.select({ total: count() }).from(users).where(and(eq(users.active, true), eq(users.role, "cashier"))),
  ]);

  const settings = settingsRows[0];
  const productCount = Number(productCountRows[0]?.total ?? 0);
  const pricedCount = Number(pricedProductRows[0]?.total ?? 0);
  const categoryCount = Number(categoryRows[0]?.total ?? 0);
  const stockCount = Number(stockRows[0]?.total ?? 0);
  const stockQuantity = Number(stockRows[0]?.quantity ?? 0);
  const cashierCount = Number(cashierRows[0]?.total ?? 0);

  const checks = [
    { title: sw ? "Taarifa za biashara" : "Business profile", detail: settings?.businessName ? (sw ? `Jina: ${settings.businessName}` : `Business name: ${settings.businessName}`) : (sw ? "Weka jina la biashara kwenye Settings." : "Add your business name in Settings."), done: Boolean(settings?.businessName?.trim()), href: "/settings", action: sw ? "Fungua Settings" : "Open settings" },
    { title: sw ? "Bidhaa zimeingizwa" : "Products imported", detail: sw ? `${productCount} bidhaa hai zimepatikana.` : `${productCount} active products found.`, done: productCount > 0, href: "/products", action: sw ? "Angalia bidhaa" : "View products" },
    { title: sw ? "Bei za kuuza zimewekwa" : "Selling prices set", detail: sw ? `${pricedCount} kati ya ${productCount} bidhaa zina bei ya rejareja.` : `${pricedCount} of ${productCount} active products have a retail price.`, done: productCount > 0 && pricedCount === productCount, href: "/products", action: sw ? "Kagua bei" : "Review prices" },
    { title: sw ? "Stoo ya kuanzia ipo" : "Opening stock available", detail: sw ? `${stockCount} bidhaa zina stock; jumla ya kiasi ni ${stockQuantity}.` : `${stockCount} products have stock; total quantity is ${stockQuantity}.`, done: stockCount > 0 && stockQuantity > 0, href: "/products", action: sw ? "Angalia stoo" : "View stock" },
    { title: sw ? "Makundi ya bidhaa" : "Product categories", detail: sw ? `${categoryCount} makundi hai yapo. Makundi ni ya hiari.` : `${categoryCount} active categories. Categories are optional.`, done: categoryCount > 0, optional: true, href: "/categories", action: sw ? "Simamia makundi" : "Manage categories" },
    { title: sw ? "Akaunti ya cashier" : "Cashier account", detail: sw ? `${cashierCount} akaunti hai za cashier zimeandaliwa.` : `${cashierCount} active cashier accounts are ready.`, done: cashierCount > 0, href: "/staff", action: sw ? "Simamia wafanyakazi" : "Manage staff" },
  ];
  const required = checks.filter((item) => !item.optional);
  const completed = required.filter((item) => item.done).length;
  const ready = completed === required.length;

  return <>
    <PageHeader title={sw ? "Maandalizi ya kuanza biashara" : "Business readiness"} description={sw ? "Kagua hatua muhimu kabla ya kuanza kutumia POS kwa mauzo." : "Check the essentials before starting sales through the POS."} />
    <section className="card mb-5 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div><div className="flex items-center gap-2 text-forest-800"><ClipboardCheck size={20}/><h2 className="section-title">{sw ? "Hali ya maandalizi" : "Setup progress"}</h2></div><p className="mt-2 text-sm text-slate-600">{sw ? `Hatua ${completed} kati ya ${required.length} muhimu zimekamilika.` : `${completed} of ${required.length} required steps completed.`}</p></div>
        <strong className="text-2xl tabular-nums text-forest-800">{Math.round(completed / required.length * 100)}%</strong>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-forest-700 transition-all" style={{ width: `${completed / required.length * 100}%` }}/></div>
      <div className={`mt-4 rounded-xl px-4 py-3 text-sm ${ready ? "border border-emerald-200 bg-emerald-50 text-emerald-900" : "border border-amber-200 bg-amber-50 text-amber-900"}`}>
        <strong>{ready ? (sw ? "Hongera! Biashara iko tayari kwa POS." : "Great! Your business is ready for the POS.") : (sw ? "Bado kuna hatua muhimu za kukamilisha." : "A few important setup steps remain.")}</strong>
        <p className="mt-1">{sw ? "Unaweza kufungua POS baada ya bidhaa kuwa na bei na stock inayopatikana. Cashier atahitaji kufungua shift yake kabla ya kuuza." : "You can use the POS once products have prices and available stock. Each cashier must open their shift before selling."}</p>
      </div>
    </section>
    <section className="card divide-y divide-slate-100">
      {checks.map((item) => <div key={item.title} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {item.done ? <CheckCircle2 className="mt-0.5 shrink-0 text-emerald-600" size={20}/> : item.optional ? <AlertCircle className="mt-0.5 shrink-0 text-slate-400" size={20}/> : <Circle className="mt-0.5 shrink-0 text-amber-500" size={20}/>}
          <div><p className="text-sm font-bold text-slate-800">{item.title} {item.optional && <span className="ml-1 text-[10px] font-medium text-slate-400">({sw ? "Hiari" : "Optional"})</span>}</p><p className="mt-1 text-xs text-slate-500">{item.detail}</p></div>
        </div>
        <Link href={item.href} className="inline-flex min-h-9 shrink-0 items-center gap-2 self-start rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-forest-800 hover:bg-slate-50 sm:self-center">{item.action}<ArrowRight size={14}/></Link>
      </div>)}
    </section>
    <p className="mt-4 text-xs leading-5 text-slate-500">{sw ? "Kumbuka: shift hufunguliwa na cashier mwenyewe kila anapoanza zamu. Checklist hii haisababishi mauzo wala kubadilisha stock." : "Note: each cashier opens their own shift when starting work. This checklist does not create sales or change stock."}</p>
  </>;
}
