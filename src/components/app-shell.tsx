import type { ReactNode } from "react";
import Link from "next/link";
import { Search, Bell } from "lucide-react";
import { and, count, desc, eq, isNull, ne, or } from "drizzle-orm";
import { getDb } from "@/db";
import { notifications, discountApprovalRequests, users, stores } from "@/db/schema";
import type { SessionUser } from "@/lib/types";
import { Sidebar } from "./sidebar";
import { Mark } from "./logo";
import { getLocale, t } from "@/i18n/server";
import { setLanguageAction } from "@/lib/actions";
import { FirstRunGuide } from "./first-run-guide";
import { NotificationRefresh } from "./notification-refresh";
import { DiscountApprovalPopup } from "./discount-approval-popup";
import { getStoreWorkspace } from "@/lib/store-workspace";
import { StoreWorkspaceSwitcher } from "./store-workspace-switcher";
import { MobileWorkspaceNav } from "./mobile-workspace-nav";

export async function AppShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  const locale = await getLocale();
  const dashboardOnly = user.accessMode === "dashboard";
  const [{ stores: workspaceStores, activeStore }, unreadRows, pendingDiscounts] = await Promise.all([
    getStoreWorkspace(user),
    getDb().select({ total: count() }).from(notifications).where(and(
      isNull(notifications.readAt),
      or(isNull(notifications.recipientUserId), eq(notifications.recipientUserId, user.id)),
      or(isNull(notifications.recordType), ne(notifications.recordType, "discount_approval")),
    )),
    user.role === "owner" ? getDb().select({ id: discountApprovalRequests.id, cashier: users.displayName, subtotal: discountApprovalRequests.subtotal, discount: discountApprovalRequests.discount, reason: discountApprovalRequests.reason, orderSummary: discountApprovalRequests.orderSummary, createdAt: discountApprovalRequests.createdAt, storeName: stores.name })
      .from(discountApprovalRequests).innerJoin(users, eq(discountApprovalRequests.cashierId, users.id)).leftJoin(stores, eq(discountApprovalRequests.storeId, stores.id))
      .where(eq(discountApprovalRequests.status, "pending")).orderBy(desc(discountApprovalRequests.createdAt)).limit(30) : Promise.resolve([]),
  ]);
  const unreadCount = (unreadRows[0]?.total ?? 0) + pendingDiscounts.length;
  return (
    <div className="min-h-screen bg-canvas lg:flex">
      <Sidebar role={user.role} displayName={user.displayName} dashboardOnly={dashboardOnly} />
      <NotificationRefresh initialCount={unreadCount} enabled={user.role === "owner" || user.role === "cashier"} />
      {user.role === "owner" && <DiscountApprovalPopup requests={pendingDiscounts} locale={locale} />}
    <FirstRunGuide userId={user.id} language={locale} />
      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-30 flex min-h-[68px] items-center justify-between gap-3 border-b border-slate-200/80 border-white/70 bg-white/75 px-3 shadow-sm backdrop-blur-2xl sm:px-7">
          <div className="flex min-w-0 items-center gap-3"><div className="lg:hidden"><Mark compact /></div><div className="min-w-0"><p className="truncate text-sm font-extrabold tracking-wide text-slate-800">POULTRY CENTRE</p><p className="truncate text-[11px] text-slate-500">{dashboardOnly ? t(locale, "mobileReadOnly") : t(locale, "workspace")}</p></div></div>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-3">
            <StoreWorkspaceSwitcher stores={workspaceStores} activeStoreId={activeStore?.id ?? ""} locale={locale} />
            <Link href={dashboardOnly ? "/dashboard" : "/notifications"} aria-label={locale === "sw" ? "Arifa" : "Notifications"} className="relative grid size-9 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"><Bell size={17}/>{unreadCount > 0 && <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>}</Link>
            {!dashboardOnly && <Link href="/search" aria-label={locale === "sw" ? "Tafuta" : "Global search"} className="grid size-9 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden"><Search size={17}/></Link>}
            <form action={setLanguageAction} aria-label={t(locale, "language") } className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button name="language" value="en" aria-pressed={locale === "en"} className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${locale === "en" ? "bg-forest-700 text-white shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>EN</button>
              <button name="language" value="sw" aria-pressed={locale === "sw"} className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${locale === "sw" ? "bg-forest-700 text-white shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>SW</button>
            </form>
            <span className="hidden text-right sm:block"><span className="block text-xs font-semibold text-slate-800">{user.displayName}</span><span className="block text-[10px] capitalize text-slate-500">{user.role.replaceAll("_", " ")}</span></span>
          </div>
        </header>
        {dashboardOnly && <div className="mx-4 mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 sm:mx-7"><strong>{t(locale, "mobileReadOnly")}.</strong> {t(locale, "desktopRequired")}</div>}
        <main className="mx-auto w-full max-w-[1500px] px-3 pb-28 pt-5 sm:px-7 sm:py-7 lg:pb-7">{children}</main>
        <footer className="px-7 pb-6 text-center text-[11px] text-slate-400">POULTRY CENTRE · Built by Brell</footer>
      </div>
      {user.accessMode === "full" && <MobileWorkspaceNav role={user.role} locale={locale} />}
    </div>
  );
}
