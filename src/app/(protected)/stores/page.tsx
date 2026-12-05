import { desc, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { branches, stores, storeStock, batches, products, stockTransfers, users, stockTransferItems } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { createBranchAction, createShopStoreAction, transferStockAction } from "@/lib/actions";
import { PageHeader } from "@/components/page-header";

export default async function StoresPage() {
  const actor = await requireUser();
  const db = getDb();
  const [branchRows, storeRows, balanceRows, batchRows, transferRows] = await Promise.all([
    db.select().from(branches).where(eq(branches.active, true)).orderBy(branches.name),
    db.select().from(stores).where(eq(stores.active, true)).orderBy(stores.storeType, stores.name),
    db.select({ storeId: storeStock.storeId, quantity: sql<string>`COALESCE(SUM(${storeStock.quantity}), 0)`, productCount: sql<number>`COUNT(DISTINCT ${batches.productId})` })
      .from(storeStock).innerJoin(batches, eq(batches.id, storeStock.batchId)).where(gt(storeStock.quantity, "0")).groupBy(storeStock.storeId),
    db.select({ storeId: storeStock.storeId, batchId: batches.id, product: products.name, sku: products.sku, unit: products.baseUnit, batchNumber: batches.batchNumber, expiryDate: batches.expiryDate, quantity: storeStock.quantity })
      .from(storeStock).innerJoin(batches, eq(batches.id, storeStock.batchId)).innerJoin(products, eq(products.id, batches.productId))
      .where(gt(storeStock.quantity, "0")).orderBy(products.name, batches.expiryDate).limit(1000),
    db.select({ transfer: stockTransfers, staff: users.displayName, productName: products.name, unit: products.baseUnit, batchNumber: batches.batchNumber, quantityTotal: sql<string>`COALESCE(SUM(${stockTransferItems.quantity}), 0)` })
      .from(stockTransfers).innerJoin(users, eq(users.id, stockTransfers.createdBy)).leftJoin(stockTransferItems, eq(stockTransferItems.transferId, stockTransfers.id)).leftJoin(products, eq(products.id, stockTransferItems.productId)).leftJoin(batches, eq(batches.id, stockTransferItems.batchId))
      .groupBy(stockTransfers.id, users.displayName, products.name, products.baseUnit, batches.batchNumber).orderBy(desc(stockTransfers.createdAt)).limit(50),
  ]);
  const balanceMap = new Map(balanceRows.map((row) => [row.storeId, row]));
  const storeMap = new Map(storeRows.map((store) => [store.id, store.name]));
  const canManage = actor.role === "owner" || actor.role === "manager" || actor.role === "stock_attendant";
  return <>
    <PageHeader title="Branches & Stores" description="Manage the Main Store, branch stores, stock balances and transfers with a traceable movement history." />
    <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {storeRows.map((store) => {
        const balance = balanceMap.get(store.id);
        return <article key={store.id} className="card p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-forest-700">{store.storeType === "main" ? "Business Main Store" : store.storeType === "shop" ? "Shop" : "Branch Store"}</p>
          <h2 className="mt-1 text-base font-extrabold text-slate-900">{store.name}</h2>
          <div className="mt-3 flex items-end justify-between gap-3"><div><p className="text-[11px] text-slate-500">Stock units</p><p className="text-xl font-extrabold text-slate-900">{Number(balance?.quantity ?? 0).toLocaleString()}</p></div><div className="text-right"><p className="text-[11px] text-slate-500">Products</p><p className="text-lg font-bold text-slate-800">{balance?.productCount ?? 0}</p></div></div>
        </article>;
      })}
    </section>
    <div className="grid gap-5 xl:grid-cols-2">
      {actor.role === "owner" && <section className="card p-4 sm:p-5">
        <h2 className="section-title">Create a branch</h2><p className="section-subtitle">A dedicated store will be created automatically for this branch.</p>
        <form action={createBranchAction} className="mt-4 space-y-3">
          <div><label className="field-label">Branch name</label><input name="name" required minLength={2} maxLength={120} className="field" placeholder="e.g. Arusha Branch"/></div>
          <div><label className="field-label">Location / address</label><input name="location" maxLength={1000} className="field" placeholder="Street, area or town"/></div>
          <div><label className="field-label">Phone (optional)</label><input name="phone" maxLength={32} className="field" placeholder="+255..."/></div>
          <button className="min-h-11 rounded-xl bg-forest-700 px-4 py-2 text-xs font-bold text-white">Create branch and store</button>
        </form>
        {branchRows.length > 0 && <div className="mt-5 border-t border-slate-100 pt-4"><h3 className="text-sm font-bold text-slate-800">Add a shop store</h3><form action={createShopStoreAction} className="mt-3 grid gap-3 sm:grid-cols-2"><div><label className="field-label">Branch</label><select name="branchId" className="field" required>{branchRows.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></div><div><label className="field-label">Shop name</label><input name="name" required minLength={2} maxLength={120} className="field" placeholder="e.g. Counter Shop 1"/></div><button className="min-h-11 rounded-xl border border-forest-200 px-4 py-2 text-xs font-bold text-forest-800 sm:col-span-2">Create shop store</button></form></div>}
      </section>}
      {canManage && <section className="card p-4 sm:p-5">
        <h2 className="section-title">Transfer stock between stores</h2><p className="section-subtitle">Choose the exact batch and quantity. The transfer updates both store balances and records who moved it.</p>
        <form action={transferStockAction} className="mt-4 space-y-3">
          <div><label className="field-label">From store</label><select name="fromStoreId" required className="field"><option value="">Select source store</option>{storeRows.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}</select></div>
          <div><label className="field-label">To store</label><select name="toStoreId" required className="field"><option value="">Select destination store</option>{storeRows.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}</select></div>
          <div><label className="field-label">Product batch</label><select name="batchId" required className="field"><option value="">Select batch</option>{batchRows.map((batch) => <option key={batch.batchId + batch.storeId} value={batch.batchId}>{batch.product} · {batch.sku} · {batch.batchNumber} · Exp {batch.expiryDate} · {Number(batch.quantity).toLocaleString()} {batch.unit} at {storeMap.get(batch.storeId)}</option>)}</select></div>
          <div><label className="field-label">Quantity to transfer</label><input name="quantity" type="number" min="0.001" step="0.001" required className="field" placeholder="0.000"/></div>
          <div><label className="field-label">Reason (optional)</label><input name="reason" maxLength={500} className="field" placeholder="Restocking branch / shop"/></div>
          <button className="min-h-11 rounded-xl bg-forest-700 px-4 py-2 text-xs font-bold text-white">Record stock transfer</button>
        </form>
      </section>}
    </div>
    <section className="card mt-5 overflow-hidden">
      <div className="border-b border-slate-100 px-4 py-4"><h2 className="section-title">Transfer history</h2><p className="section-subtitle">A record of the person, source, destination and time of each transfer.</p></div>
      {transferRows.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Reference</th><th>From</th><th>To</th><th>Product / batch</th><th>Quantity</th><th>Recorded by</th><th>Date & time</th></tr></thead><tbody>{transferRows.map(({ transfer, staff, productName, unit, batchNumber, quantityTotal }) => <tr key={transfer.id}><td className="font-bold">{transfer.reference}</td><td>{storeMap.get(transfer.fromStoreId) ?? "—"}</td><td>{storeMap.get(transfer.toStoreId) ?? "—"}</td><td>{productName ?? "—"} · {batchNumber ?? "—"}</td><td>{Number(quantityTotal).toLocaleString()} {unit ?? ""}</td><td>{staff}</td><td>{new Date(transfer.createdAt).toLocaleString("en-TZ", { timeZone: "Africa/Dar_es_Salaam" })}</td></tr>)}</tbody></table></div> : <p className="px-4 py-10 text-center text-sm text-slate-500">No stock transfers recorded yet.</p>}
    </section>
    <section className="card mt-5 overflow-hidden">
      <div className="border-b border-slate-100 px-4 py-4"><h2 className="section-title">Branch directory</h2><p className="section-subtitle">Every branch has its own stock store.</p></div>
      {branchRows.length ? <div className="divide-y divide-slate-100">{branchRows.map((branch) => <div key={branch.id} className="flex flex-wrap justify-between gap-2 px-4 py-3"><div><p className="text-sm font-bold text-slate-800">{branch.name}</p><p className="text-xs text-slate-500">{branch.location || "Location not set"} {branch.phone ? " · " + branch.phone : ""}</p></div><span className="badge badge-green">Active</span></div>)}</div> : <p className="px-4 py-10 text-center text-sm text-slate-500">No branches created yet.</p>}
    </section>
  </>;
}
