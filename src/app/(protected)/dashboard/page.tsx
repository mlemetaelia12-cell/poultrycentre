import Link from "next/link";
import {
  AlertTriangle, ArrowUpRight, CalendarClock, BarChart3,
  Coins, Package, ReceiptText, ShoppingCart, TrendingUp, Wallet,
} from "lucide-react";
import { getDashboardData } from "@/lib/dashboard-data";
import { getDb } from "@/db";
import { discountApprovalRequests, users } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { decideDiscountApprovalAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { money } from "@/lib/format";
import { getLocale, t } from "@/i18n/server";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";

export default async function DashboardPage() {
  const user = await requireUser();
  const [data, locale, pendingDiscounts] = await Promise.all([
    getDashboardData(user.role, user.id), getLocale(),
    user.role === "owner" ? getDb().select({ id: discountApprovalRequests.id, cashier: users.displayName, subtotal: discountApprovalRequests.subtotal, discount: discountApprovalRequests.discount, reason: discountApprovalRequests.reason, orderSummary: discountApprovalRequests.orderSummary, createdAt: discountApprovalRequests.createdAt }).from(discountApprovalRequests).innerJoin(users, eq(discountApprovalRequests.cashierId, users.id)).where(eq(discountApprovalRequests.status, "pending")).orderBy(desc(discountApprovalRequests.createdAt)).limit(30) : Promise.resolve([]),
  ]);
  const sw = locale === "sw";
  const ownerView = data.showFinancials;
  const today = new Intl.DateTimeFormat(sw ? "sw-TZ" : "en-TZ", {
    dateStyle: "full", timeZone: "Africa/Dar_es_Salaam",
  }).format(new Date());
  const overdueDebtCount = user.role === "stock_attendant" ? 0 : data.overdueDebts.length;
  const totalAlerts = data.lowStockProducts.length + data.expiryBatches.length +
    data.expiredBatches.length + overdueDebtCount;
  const maxSales = Math.max(1, ...data.chart.map((day) => day.sales));
  const insights = [
    data.expiredBatches.length ? (sw ? `Kuna batch ${data.expiredBatches.length} zilizo-expire zenye stock. Zikague kabla ya kuuza.` : `${data.expiredBatches.length} expired batches still have stock. Review them before selling.`) : null,
    data.lowStockProducts.length ? (sw ? `Bidhaa ${data.lowStockProducts.length} zimefika au ziko chini ya kiwango cha reorder.` : `${data.lowStockProducts.length} products are at or below their reorder level.`) : null,
    overdueDebtCount ? (sw ? `Kuna madeni ${data.overdueDebts.length} yaliyochelewa kulipwa.` : `${data.overdueDebts.length} customer balances are overdue.`) : null,
    !totalAlerts ? (sw ? "Hakuna tahadhari muhimu kwa sasa. Endelea kufuatilia biashara." : "No critical alerts right now. Keep monitoring business activity.") : null,
  ].filter(Boolean) as string[];

  return <>
    <PageHeader title={sw ? "Muhtasari wa biashara" : "Business overview"}
      description={sw ? "Picha ya haraka ya kinachoendelea kwenye biashara yako." : "A live snapshot of what is happening across your business."}
      action={<span className="rounded-full bg-forest-50 px-3 py-1.5 text-[11px] font-semibold text-forest-700">{today}</span>} />

    {user.role === "owner" && pendingDiscounts.length > 0 && <section className="card mb-5 overflow-hidden border-amber-200">
      <div className="border-b border-amber-100 bg-amber-50/70 px-4 py-4 sm:px-5">
        <h2 className="section-title text-amber-950">{sw ? "Maombi ya idhini ya punguzo" : "Discount approvals"}</h2>
        <p className="section-subtitle">{sw ? "Kagua bidhaa, kiasi na sababu kabla ya kuidhinisha." : "Review the items, amount and reason before approving."}</p>
      </div>
      <div className="divide-y divide-slate-100">
        {pendingDiscounts.map((request) => {
          const items = Array.isArray(request.orderSummary) ? request.orderSummary as Array<{ productId: string; quantity: number; unitName: string; unitPrice: number }> : [];
          return <article key={request.id} className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="text-sm font-bold text-slate-900">{request.cashier}</p><p className="text-[11px] text-slate-500">{new Date(request.createdAt).toLocaleString(sw ? "sw-TZ" : "en-TZ", { timeZone: "Africa/Dar_es_Salaam" })}</p></div>
              <p className="text-lg font-extrabold text-amber-800">{money(Number(request.discount))}</p>
            </div>
            <p className="text-xs text-slate-600">{sw ? "Jumla kabla ya punguzo:" : "Subtotal:"} <strong>{money(Number(request.subtotal))}</strong></p>
            <p className="text-xs text-slate-700">{sw ? "Sababu:" : "Reason:"} {request.reason}</p>
            <ul className="space-y-1 rounded-xl bg-slate-50 p-3">{items.map((item, index) => <li key={index} className="text-xs text-slate-700">{item.quantity} × {item.unitName} · {money(item.unitPrice)} <span className="text-slate-400">({item.productId.slice(0, 8)})</span></li>)}</ul>
            <div className="flex flex-wrap gap-2">
              <form action={decideDiscountApprovalAction}><input type="hidden" name="requestId" value={request.id}/><button name="decision" value="approved" className="min-h-11 rounded-xl bg-forest-700 px-4 py-2 text-xs font-bold text-white">{sw ? "Idhinisha" : "Approve"}</button></form>
              <form action={decideDiscountApprovalAction}><input type="hidden" name="requestId" value={request.id}/><button name="decision" value="declined" className="min-h-11 rounded-xl border border-red-200 px-4 py-2 text-xs font-bold text-red-700">{sw ? "Kataa" : "Decline"}</button></form>
            </div>
          </article>;
        })}
      </div>
    </section>}
    <section className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      {data.showSales && <StatCard label={t(locale, "todaySales")} value={money(data.todaySales)} icon={<ReceiptText size={18} />} />}
      {ownerView && <StatCard label={sw ? "Faida halisi leo" : "Net profit today"} value={money(data.todayProfit)} icon={<Coins size={18} />} accent="green" />}
      {ownerView && <StatCard label={t(locale, "todayExpenses")} value={money(data.todayExpenses)} icon={<Wallet size={18} />} accent="amber" />}
      {ownerView && <StatCard label={t(locale, "outstandingDebts")} value={money(data.debts)} icon={<Coins size={18} />} accent="amber" />}
      <StatCard label={t(locale, "lowStock")} value={String(data.lowStockProducts.length)} icon={<AlertTriangle size={18} />} accent={data.lowStockProducts.length ? "amber" : "green"} />
    </section>

    {ownerView && <section className="card mb-5 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
        <div><h2 className="section-title">{sw ? "Muhtasari wa biashara wa leo" : "Today's business summary"}</h2>
          <p className="section-subtitle">{sw ? "Takwimu za siku hii kwa muda wa Tanzania." : "Today's figures using Tanzania local time."}</p></div>
        <Link href="/daily-report" className="inline-flex items-center gap-1 rounded-xl bg-forest-700 px-3 py-2.5 text-xs font-bold text-white">{sw ? "Ripoti ya siku" : "Daily report"} <ArrowUpRight size={14}/></Link>
      </div>
      <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 sm:grid-cols-4 sm:divide-y-0">
        <div className="p-4"><p className="text-[11px] text-slate-500">{sw ? "Mauzo ya mwezi" : "Month sales"}</p><p className="mt-1 text-lg font-extrabold text-slate-900">{money(data.monthSales)}</p></div>
        <div className="p-4"><p className="text-[11px] text-slate-500">{sw ? "Faida halisi mwezi huu" : "Month net profit"}</p><p className="mt-1 text-lg font-extrabold text-emerald-700">{money(data.monthNetProfit)}</p></div>
        <div className="p-4"><p className="text-[11px] text-slate-500">{sw ? "Matumizi ya mwezi" : "Month expenses"}</p><p className="mt-1 text-lg font-extrabold text-slate-900">{money(data.monthExpenses)}</p></div>
        <div className="p-4"><p className="text-[11px] text-slate-500">{sw ? "Thamani ya stoo" : "Inventory value"}</p><p className="mt-1 text-lg font-extrabold text-slate-900">{money(data.stockValue)}</p></div>
      </div>
    </section>}

    <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
      {data.showSales && <section className="card p-4 sm:p-5">
        <div className="mb-5 flex items-center justify-between gap-3"><div><h2 className="section-title">{sw ? "Mwenendo wa mauzo" : "Sales trend"}</h2><p className="section-subtitle">{sw ? "Mauzo ya siku 7 zilizopita." : "Sales across the last 7 days."}</p></div><BarChart3 className="text-forest-700" size={20}/></div>
        <div className="flex h-44 items-end gap-2 border-b border-slate-100 pb-2">
          {data.chart.map((day) => <div key={day.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
            <div className="flex h-full w-full items-end"><div title={money(day.sales)} className="w-full rounded-t-md bg-forest-600 transition-all" style={{ height: `${Math.max(day.sales > 0 ? 5 : 0, day.sales / maxSales * 100)}%` }}/></div>
            <span className="text-[10px] text-slate-500">{day.day}</span>
          </div>)}
        </div>
        <p className="mt-3 text-[11px] text-slate-500">{sw ? "Gusa au elekeza juu ya nguzo kuona mauzo ya siku." : "Hover over a bar to inspect that day's sales."}</p>
      </section>}

      <section className="card p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between"><div><h2 className="section-title">{sw ? "Smart business alerts" : "Smart business alerts"}</h2><p className="section-subtitle">{sw ? "Mambo yanayohitaji uangalizi." : "Items that may need your attention."}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${totalAlerts ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>{totalAlerts} {sw ? "tahadhari" : "alerts"}</span></div>
        <div className="space-y-3">
          {data.expiredBatches.length > 0 && <Link href="/inventory" className="flex items-start gap-3 rounded-xl border border-red-100 bg-red-50/70 p-3"><AlertTriangle size={17} className="mt-0.5 shrink-0 text-red-600"/><span className="min-w-0"><strong className="block text-xs text-red-800">{data.expiredBatches.length} {sw ? "batch zilizo-expire" : "expired batches"}</strong><span className="text-[11px] text-red-700">{sw ? "Kagua stock iliyo-expire." : "Review expired stock immediately."}</span></span></Link>}
          {data.lowStockProducts.length > 0 && <Link href="/products?filter=low-stock" className="flex items-start gap-3 rounded-xl border border-amber-100 bg-amber-50/70 p-3"><Package size={17} className="mt-0.5 shrink-0 text-amber-700"/><span className="min-w-0"><strong className="block text-xs text-amber-900">{data.lowStockProducts.length} {sw ? "bidhaa stock ndogo" : "low-stock products"}</strong><span className="text-[11px] text-amber-800">{sw ? "Panga manunuzi kabla stock haijaisha." : "Plan replenishment before stock runs out."}</span></span></Link>}
          {data.expiryBatches.length > 0 && <Link href="/inventory" className="flex items-start gap-3 rounded-xl border border-orange-100 bg-orange-50/70 p-3"><CalendarClock size={17} className="mt-0.5 shrink-0 text-orange-700"/><span className="min-w-0"><strong className="block text-xs text-orange-900">{data.expiryBatches.length} {sw ? "batch zinakaribia expiry" : "batches nearing expiry"}</strong><span className="text-[11px] text-orange-800">{sw ? "Tumia batch zinazo-expire mapema kwa utaratibu salama." : "Review near-expiry batches and apply FEFO."}</span></span></Link>}
          {overdueDebtCount > 0 && <Link href="/debts" className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"><Wallet size={17} className="mt-0.5 shrink-0 text-slate-600"/><span className="min-w-0"><strong className="block text-xs text-slate-800">{overdueDebtCount} {sw ? "madeni yamechelewa" : "overdue customer balances"}</strong><span className="text-[11px] text-slate-600">{sw ? "Fuatilia wateja wenye malipo yaliyochelewa." : "Follow up customers with overdue balances."}</span></span></Link>}
          {!totalAlerts && <p className="rounded-xl bg-emerald-50 p-4 text-xs text-emerald-800">{sw ? "Hongera! Hakuna tahadhari muhimu zilizopatikana." : "All clear. No critical stock or debt alerts found."}</p>}
        </div>
      </section>
    </div>

    <div className="mt-5 grid gap-5 xl:grid-cols-2">
      {data.showSales && <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4"><div><h2 className="section-title">{sw ? "Bidhaa zinazouzwa zaidi" : "Top-selling products"}</h2><p className="section-subtitle">{sw ? "Kwa mwezi huu." : "Based on quantity sold this month."}</p></div><TrendingUp size={18} className="text-forest-700"/></div>
        {data.bestSellers.length ? <div className="divide-y divide-slate-100">{data.bestSellers.map((item, index) => <div key={item.name} className="flex items-center justify-between gap-3 px-4 py-3"><div className="flex min-w-0 items-center gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-lg bg-forest-50 text-xs font-bold text-forest-700">{index + 1}</span><span className="truncate text-sm font-semibold text-slate-800">{item.name}</span></div><div className="shrink-0 text-right"><p className="text-sm font-bold text-slate-900">{Number(item.quantity).toLocaleString()}</p><p className="text-[10px] text-slate-500">{money(Number(item.revenue))}</p></div></div>)}</div> : <p className="px-4 py-8 text-center text-sm text-slate-500">{sw ? "Bado hakuna mauzo ya kutosha." : "No sales data yet."}</p>}
      </section>}
      <section className="card p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2"><ZapIcon/><div><h2 className="section-title">{sw ? "Mapendekezo ya mfumo" : "Smart recommendations"}</h2><p className="section-subtitle">{sw ? "Hatua zinazopendekezwa kutokana na data ya sasa." : "Suggested next steps based on current business data."}</p></div></div>
        <ul className="space-y-3">{insights.map((insight, index) => <li key={index} className="flex gap-2 text-xs leading-5 text-slate-700"><span className="mt-1 size-1.5 shrink-0 rounded-full bg-forest-600"/>{insight}</li>)}</ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/sales" className="inline-flex items-center gap-2 rounded-xl bg-forest-700 px-3 py-2.5 text-xs font-bold text-white"><ShoppingCart size={14}/>{sw ? "Anza kuuza" : "Quick POS"}</Link>
          <Link href="/products" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700"><Package size={14}/>{sw ? "Bidhaa" : "Products"}</Link>
          {ownerView && <Link href="/daily-report" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700"><ReceiptText size={14}/>{sw ? "Ripoti" : "Reports"}</Link>}
        </div>
      </section>
    </div>
    {!user.accessMode || user.accessMode === "full" ? <section className="card mt-5 p-4 sm:p-5">
      <h2 className="section-title">{sw ? "Vitendo vya haraka" : "Quick actions"}</h2><p className="section-subtitle">{sw ? "Fikia kazi muhimu kwa haraka." : "Jump straight into everyday tasks."}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/sales" className="rounded-xl bg-forest-700 px-4 py-3 text-xs font-bold text-white">{sw ? "Fungua POS" : "Open POS"}</Link>
        <Link href="/sales/history" className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-700">{sw ? "Historia ya mauzo" : "Sales history"}</Link>
        {ownerView && <Link href="/expenses" className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-700">{sw ? "Rekodi matumizi" : "Record expense"}</Link>}
      </div>
    </section> : null}
  </>;
}

function ZapIcon() {
  return <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-forest-50 text-forest-700"><TrendingUp size={17}/></span>;
}
