"use client";

import { ArrowLeftRight, Store } from "lucide-react";
import { switchActiveStoreAction } from "@/lib/actions";

type StoreOption = { id: string; name: string; storeType: string; branchName: string | null };

export function StoreWorkspaceSwitcher({ stores, activeStoreId, locale }: {
  stores: StoreOption[];
  activeStoreId: string;
  locale: "en" | "sw";
}) {
  const sw = locale === "sw";
  if (stores.length <= 1) return (
    <span className="hidden max-w-40 items-center gap-2 truncate rounded-xl border border-white/40 bg-white/45 px-3 py-2 text-xs font-semibold text-slate-700 backdrop-blur-xl sm:inline-flex">
      <Store size={14} /> {stores[0]?.name ?? (sw ? "Hakuna stoo" : "No store")}
    </span>
  );

  return (
    <form action={switchActiveStoreAction} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/50 bg-white/65 p-1.5 shadow-sm backdrop-blur-2xl">
      <label htmlFor="active-store-workspace" className="sr-only">{sw ? "Chagua biashara au stoo" : "Choose business or store"}</label>
      <ArrowLeftRight size={15} className="ml-1 shrink-0 text-forest-700" />
      <select
        id="active-store-workspace"
        name="storeId"
        value={activeStoreId}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="max-w-[150px] min-w-0 bg-transparent py-1.5 pr-2 text-[11px] font-bold text-slate-800 outline-none sm:max-w-[220px] sm:text-xs"
        aria-label={sw ? "Chagua biashara au stoo" : "Choose business or store"}
      >
        {stores.map((store) => (
          <option key={store.id} value={store.id}>
            {store.branchName ? store.branchName + " · " : ""}{store.name}
          </option>
        ))}
      </select>
    </form>
  );
}
