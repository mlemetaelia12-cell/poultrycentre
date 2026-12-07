import "server-only";

import { cookies } from "next/headers";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { branches, stores } from "@/db/schema";
import type { SessionUser } from "@/lib/types";

export async function getStoreWorkspace(user: SessionUser) {
  const rows = await getDb()
    .select({ id: stores.id, name: stores.name, storeType: stores.storeType, branchId: stores.branchId, branchName: branches.name })
    .from(stores)
    .leftJoin(branches, eq(stores.branchId, branches.id))
    .where(eq(stores.active, true))
    .orderBy(asc(branches.name), asc(stores.storeType), asc(stores.name));

  const mainStore = rows.find((store) => store.storeType === "main");
  const permittedStores = user.role === "owner" || user.role === "manager"
    ? rows
    : rows.filter((store) => store.id === (user.defaultStoreId ?? mainStore?.id));

  const selectedId = (await cookies()).get("pc_active_store")?.value;
  const activeStore = permittedStores.find((store) => store.id === selectedId)
    ?? permittedStores.find((store) => store.id === user.defaultStoreId)
    ?? permittedStores.find((store) => store.storeType === "main")
    ?? permittedStores[0]
    ?? null;

  return { stores: permittedStores, activeStore };
}
