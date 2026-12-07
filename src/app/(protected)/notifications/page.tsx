import { desc, eq, isNull, or } from "drizzle-orm";
import { Bell, CheckCheck, ShieldAlert, Package, CreditCard, Wallet, Info } from "lucide-react";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { dateTime } from "@/lib/format";

const categories = [
  { id: "all", title: "All alerts", titleSw: "Arifa zote", types: [] as string[], icon: Bell },
  { id: "stock", title: "Stock", titleSw: "Stoo", types: ["low_stock", "expiry", "expired", "stock_adjustment"], icon: Package },
  { id: "debts", title: "Debts", titleSw: "Madeni", types: ["overdue_debt"], icon: CreditCard },
  { id: "finance", title: "Finance", titleSw: "Fedha", types: ["cash_discrepancy", "discount"], icon: Wallet },
  { id: "security", title: "Security & system", titleSw: "Usalama na mfumo", types: ["security", "system"], icon: ShieldAlert },
];

export default async function NotificationsPage({ searchParams }: { searchParams?: Promise<{ category?: string }> }) {
  const actor = await requireUser();
  const sw = actor.language === "sw";
  const params = searchParams ? await searchParams : undefined;
  const selected = categories.some((category) => category.id === params?.category) ? params?.category ?? "all" : "all";
  const allRows = await getDb().select().from(notifications)
    .where(or(isNull(notifications.recipientUserId), eq(notifications.recipientUserId, actor.id)))
    .orderBy(desc(notifications.createdAt)).limit(200);
  const category = categories.find((item) => item.id === selected) ?? categories[0];
  const rows = selected === "all" ? allRows : allRows.filter((row) => category.types.includes(row.type));
  const canMark = hasPermission(actor.role, "notifications:write") && actor.accessMode === "full";
  const unread = allRows.filter((row) => !row.readAt).length;

  return <>
    <PageHeader title={sw ? "Arifa" : "Notifications"} description={sw ? "Arifa zimegawanywa kwa mada ili uweze kufuatilia kilicho muhimu kwa haraka." : "Alerts are grouped by topic so you can quickly review what needs attention."} action={canMark ? <form action={markAllNotificationsReadAction}><button className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"><CheckCheck size={15} /> {sw ? "Soma zote" : "Mark all read"}</button></form> : undefined} />
    <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
      {categories.map((item) => {
        const count = item.id === "all" ? allRows.length : allRows.filter((row) => item.types.includes(row.type)).length;
        const Icon = item.icon;
        return <a key={item.id} href={item.id === "all" ? "/notifications" : "/notifications?category=" + item.id} className={"flex min-w-0 items-center gap-2 rounded-2xl border p-3 transition " + (selected === item.id ? "border-forest-300 bg-forest-50 shadow-sm" : "border-slate-200 bg-white hover:bg-slate-50")}>
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-forest-700 shadow-sm"><Icon size={16} /></span>
          <span className="min-w-0"><span className="block truncate text-xs font-bold text-slate-800">{sw ? item.titleSw : item.title}</span><span className="text-[10px] text-slate-500">{count} {sw ? "arifa" : "alerts"}</span></span>
        </a>;
      })}
    </div>
    <div className="mb-3 flex items-center justify-between gap-2"><h2 className="section-title">{sw ? category.titleSw : category.title}</h2><span className="text-xs text-slate-500">{unread} {sw ? "hazijasomwa" : "unread"}</span></div>
    {rows.length ? <div className="grid gap-3 md:grid-cols-2">
      {rows.map((notice) => {
        const isCritical = notice.type === "expired" || notice.type === "security";
        const isWarning = notice.type === "low_stock" || notice.type === "expiry" || notice.type === "overdue_debt" || notice.type === "cash_discrepancy";
        const Icon = isCritical ? ShieldAlert : isWarning ? Package : Info;
        return <article key={notice.id} className={"card flex min-w-0 gap-3 p-4 " + (notice.readAt ? "opacity-75" : "border-emerald-200")}>
          <span className={"mt-0.5 grid size-10 shrink-0 place-items-center rounded-2xl " + (isCritical ? "bg-red-50 text-red-700" : isWarning ? "bg-amber-50 text-amber-700" : "bg-forest-50 text-forest-700")}><Icon size={18} /></span>
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="break-words text-sm font-extrabold text-slate-800">{notice.title}</h3><span className={"badge " + (notice.readAt ? "badge-gray" : "badge-green")}>{notice.readAt ? (sw ? "Imesomwa" : "Read") : (sw ? "Mpya" : "New")}</span></div><p className="mt-1 text-sm leading-6 text-slate-600">{notice.message}</p><div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-[10px] text-slate-400">{dateTime(notice.createdAt)} · {notice.type.replaceAll("_", " ")}</span>{canMark && !notice.readAt && <form action={markNotificationReadAction}><input type="hidden" name="id" value={notice.id} /><button className="rounded-lg border border-slate-200 px-3 py-1.5 text-[10px] font-bold text-slate-600 hover:bg-slate-50">{sw ? "Soma" : "Mark read"}</button></form>}</div></div>
        </article>;
      })}
    </div> : <div className="card py-16 text-center"><Bell className="mx-auto text-slate-300" size={28} /><p className="mt-3 text-sm font-semibold text-slate-600">{sw ? "Hakuna arifa katika kundi hili." : "No alerts in this category."}</p><p className="mt-1 text-xs text-slate-400">{sw ? "Arifa mpya zitaonekana hapa." : "New operational and security alerts will appear here."}</p></div>}
  </>;
}
