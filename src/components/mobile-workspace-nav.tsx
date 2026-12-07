import Link from "next/link";
import { Bell, CreditCard, LayoutDashboard, Package, ShoppingCart, Wallet } from "lucide-react";
import type { Role } from "@/lib/types";
import { hasPermission } from "@/lib/permissions";

export function MobileWorkspaceNav({ role, locale }: { role: Role; locale: "en" | "sw" }) {
  const sw = locale === "sw";
  const links = [
    { href: "/dashboard", label: sw ? "Nyumbani" : "Home", icon: LayoutDashboard, permission: "dashboard:read" as const },
    { href: "/sales", label: sw ? "Mauzo" : "Sell", icon: ShoppingCart, permission: "sales:read" as const },
    { href: "/products", label: sw ? "Bidhaa" : "Stock", icon: Package, permission: "products:read" as const },
    { href: "/debts", label: sw ? "Madeni" : "Debts", icon: CreditCard, permission: "debts:read" as const },
    { href: "/expenses", label: sw ? "Matumizi" : "Expenses", icon: Wallet, permission: "expenses:read" as const },
    { href: "/notifications", label: sw ? "Arifa" : "Alerts", icon: Bell, permission: "notifications:read" as const },
  ].filter((item) => hasPermission(role, item.permission));

  return (
    <nav aria-label={sw ? "Urambazaji wa simu" : "Mobile navigation"} className="no-print fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-xl items-center justify-around gap-1 rounded-[26px] border border-white/70 bg-white/75 px-2 pt-2 shadow-[0_12px_44px_rgba(15,45,30,.18)] backdrop-blur-2xl lg:hidden" style={{ paddingBottom: "calc(.5rem + env(safe-area-inset-bottom))" }}>
      {links.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 text-[9px] font-bold text-slate-600 transition hover:bg-emerald-50 hover:text-forest-800">
          <Icon size={18} strokeWidth={1.9} />
          <span className="max-w-full truncate">{label}</span>
        </Link>
      ))}
    </nav>
  );
}
