import { and, desc, eq, gte, isNull, lt, or } from "drizzle-orm";
import { Wallet } from "lucide-react";
import { getDb } from "@/db";
import { expenses, users } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { createExpenseAction } from "@/lib/actions";
import { PageHeader } from "@/components/page-header";
import { dateTime, money, todayDateTz } from "@/lib/format";
import { getLocale } from "@/i18n/server";
import { getStoreWorkspace } from "@/lib/store-workspace";
import { requireUser } from "@/lib/auth";
import { ExpenseReportTools } from "@/components/expense-report-tools";

const validDate = (value?: string) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()));

export default async function ExpensesPage({ searchParams }: { searchParams?: Promise<{ from?: string; to?: string; category?: string }> }) {
  const db = getDb();
  const actor = await requireUser();
  const locale = await getLocale();
  const sw = locale === "sw";
  const { activeStore } = await getStoreWorkspace(actor);
  const today = todayDateTz();
  const monthStart = `${today.slice(0, 7)}-01`;
  const params = searchParams ? await searchParams : undefined;
  const from = validDate(params?.from) ? params!.from! : monthStart;
  const to = validDate(params?.to) ? params!.to! : today;
  const requestedCategory = params?.category ?? "";
  const fromDate = new Date(`${from}T00:00:00+03:00`);
  const toExclusive = new Date(`${to}T00:00:00+03:00`);
  toExclusive.setUTCDate(toExclusive.getUTCDate() + 1);
  const storeFilter = activeStore
    ? activeStore.storeType === "main" && (actor.role === "owner" || actor.role === "manager")
      ? or(eq(expenses.storeId, activeStore.id), isNull(expenses.storeId))
      : eq(expenses.storeId, activeStore.id)
    : undefined;
  const periodRows = await db.select({ expense: expenses, staff: users.displayName })
    .from(expenses).innerJoin(users, eq(expenses.createdBy, users.id))
    .where(and(gte(expenses.spentAt, fromDate), lt(expenses.spentAt, toExclusive), storeFilter))
    .orderBy(desc(expenses.spentAt)).limit(1000);
  const categoryOptions = [...new Set(periodRows.map((row) => row.expense.category))].sort();
  const selectedCategory = categoryOptions.includes(requestedCategory) ? requestedCategory : "";
  const rows = selectedCategory ? periodRows.filter((row) => row.expense.category === selectedCategory) : periodRows;

  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    const day = row.expense.spentAt.toLocaleDateString("en-CA", { timeZone: "Africa/Dar_es_Salaam" });
    grouped.set(day, [...(grouped.get(day) ?? []), row]);
  }
  const total = rows.reduce((sum, row) => sum + Number(row.expense.amount), 0);
  const categories = new Set(rows.map((row) => row.expense.category)).size;
  const fmt = (amount: number) => new Intl.NumberFormat("en-TZ", { maximumFractionDigits: 0 }).format(amount);
  const messageLines = [
    "POULTRY CENTRE · EXPENSE REPORT",
    `Store: ${activeStore?.name ?? "All stores"}`,
    `Period: ${from} to ${to}`,
    `Total expenses: TSh ${fmt(total)}`,
    `Entries: ${rows.length}`,
    ...[...grouped.entries()].map(([day, dayRows]) => `${day}: TSh ${fmt(dayRows.reduce((sum, row) => sum + Number(row.expense.amount), 0))} · ${dayRows.length} entries`),
    "",
    ...rows.slice(0, 60).map(({ expense }) => `${expense.category}: TSh ${fmt(Number(expense.amount))} — ${expense.description}`),
  ];
  const shareMessage = messageLines.join("\n");

  return <>
    <PageHeader title={sw ? "Matumizi ya biashara" : "Business expenses"} description={sw ? "Rekodi, chambua na chapisha matumizi kwa siku au mwezi." : "Record, review and print shop expenses by day or month."} />
    <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="card p-4"><p className="text-xs text-slate-500">{sw ? "Jumla ya kipindi" : "Period total"}</p><p className="mt-2 text-xl font-extrabold text-slate-900">{money(total)}</p></div>
      <div className="card p-4"><p className="text-xs text-slate-500">{sw ? "Rekodi" : "Entries"}</p><p className="mt-2 text-xl font-extrabold text-slate-900">{rows.length}</p></div>
      <div className="card p-4"><p className="text-xs text-slate-500">{sw ? "Makundi" : "Categories"}</p><p className="mt-2 text-xl font-extrabold text-slate-900">{categories}</p></div>
      <div className="card p-4"><p className="text-xs text-slate-500">{sw ? "Stoo / workspace" : "Store workspace"}</p><p className="mt-2 truncate text-sm font-extrabold text-slate-900">{activeStore?.name ?? "—"}</p></div>
    </div>
    <div className="no-print mb-4 grid gap-3">
      <form method="get" className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto_auto] lg:items-end">
        <div><label className="field-label" htmlFor="expense-from">{sw ? "Kuanzia tarehe" : "From date"}</label><input id="expense-from" name="from" type="date" value={from} className="field" /></div>
        <div><label className="field-label" htmlFor="expense-to">{sw ? "Mpaka tarehe" : "To date"}</label><input id="expense-to" name="to" type="date" value={to} className="field" /></div>
        <div><label className="field-label" htmlFor="expense-category">{sw ? "Kundi" : "Category"}</label><select id="expense-category" name="category" value={selectedCategory} className="field"><option value="">{sw ? "Makundi yote" : "All categories"}</option>{categoryOptions.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
        <button className="min-h-11 rounded-xl bg-forest-700 px-4 text-xs font-bold text-white">{sw ? "Tumia kichujio" : "Apply filter"}</button>
        <a href={`/expenses?from=${monthStart}&to=${today}`} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-600">{sw ? "Mwezi huu" : "This month"}</a>
        <a href={`/expenses?from=${today}&to=${today}`} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-600">{sw ? "Leo" : "Today"}</a>
      </form>
      <ExpenseReportTools message={shareMessage} locale={locale} />
    </div>

    <section className="card no-print mb-5 p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2"><Wallet size={18} className="text-forest-700" /><div><h2 className="section-title">{sw ? "Rekodi matumizi" : "Record an expense"}</h2><p className="section-subtitle">{sw ? "Matumizi yatahusishwa na workspace uliyochagua." : "This expense will be recorded against the selected store workspace."}</p></div></div>
      <ActionForm action={createExpenseAction} idempotency submitLabel={sw ? "Hifadhi matumizi" : "Save expense"} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <input type="hidden" name="storeId" value={activeStore?.id ?? ""} />
        <div><label className="field-label">{sw ? "Aina ya matumizi *" : "Expense category *"}</label><input name="category" required minLength={2} maxLength={40} className="field" placeholder={sw ? "Mfano: Usafiri" : "e.g. Transport"} /></div>
        <div className="xl:col-span-2"><label className="field-label">{sw ? "Sababu / maelezo *" : "Description *"}</label><input name="description" required className="field" /></div>
        <div><label className="field-label">{sw ? "Kiasi (TZS) *" : "Amount (TZS) *"}</label><input name="amount" type="number" min="0.01" step="0.01" required className="field" /></div>
        <div><label className="field-label">{sw ? "Njia ya malipo *" : "Payment method *"}</label><select name="method" className="field"><option value="cash">Cash</option><option value="mpesa">M-Pesa</option><option value="mixx">Mixx by Yas</option><option value="airtel_money">Airtel Money</option><option value="halopesa">HaloPesa</option><option value="bank_transfer">Bank transfer</option></select></div>
        <div className="sm:col-span-2"><label className="field-label">{sw ? "Namba ya muamala (si lazima)" : "Payment reference (optional)"}</label><input name="reference" className="field" /></div>
      </ActionForm>
    </section>

    <div className="mb-3 flex items-center justify-between gap-3"><h2 className="section-title">{sw ? "Historia kwa siku" : "Daily expense history"}</h2><span className="text-xs text-slate-500">{from} — {to}</span></div>
    {grouped.size ? <div className="space-y-3">
      {[...grouped.entries()].map(([day, dayRows]) => {
        const dayTotal = dayRows.reduce((sum, row) => sum + Number(row.expense.amount), 0);
        return <details key={day} open className="card overflow-hidden">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
            <span><span className="block text-sm font-extrabold text-slate-800">{day}</span><span className="text-[10px] text-slate-500">{dayRows.length} {sw ? "rekodi" : "entries"}</span></span>
            <span className="text-sm font-extrabold tabular-nums text-slate-900">{money(dayTotal)}</span>
          </summary>
          <div className="grid gap-2 border-t border-slate-100 p-3 sm:grid-cols-2 xl:grid-cols-3">
            {dayRows.map(({ expense, staff }) => <article key={expense.id} className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-start justify-between gap-2"><span className="badge badge-gray">{expense.category}</span><strong className="shrink-0 text-sm tabular-nums text-slate-900">{money(expense.amount)}</strong></div>
              <p className="mt-2 break-words text-xs font-semibold text-slate-800">{expense.description}</p>
              <p className="mt-1 text-[10px] text-slate-500">{dateTime(expense.spentAt)} · {expense.method.replaceAll("_", " ")} · {staff}</p>
              {expense.reference && <p className="mt-1 text-[10px] text-slate-400">{sw ? "Rejea" : "Reference"}: {expense.reference}</p>}
            </article>)}
          </div>
        </details>;
      })}
    </div> : <div className="card py-14 text-center"><p className="text-sm font-bold text-slate-700">{sw ? "Hakuna matumizi kwenye kipindi hiki." : "No expenses found for this period."}</p><p className="mt-1 text-xs text-slate-500">{sw ? "Badili tarehe au rekodi matumizi mapya." : "Change the dates or record a new expense."}</p></div>}
  </>;
}
