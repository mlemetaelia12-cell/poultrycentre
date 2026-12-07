"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import type { ActionState } from "@/lib/actions";
import type { Locale } from "@/i18n/messages";

type StoreOption = { id: string; name: string };
type BatchOption = {
  storeId: string;
  batchId: string;
  product: string;
  sku: string;
  unit: string;
  batchNumber: string;
  expiryDate: string;
  quantity: string;
};
type TransferAction = (state: ActionState, formData: FormData) => Promise<ActionState>;

export function StoreTransferForm({ stores, batches, action, locale, defaultFromStoreId }: {
  locale: Locale;
  defaultFromStoreId?: string;
  stores: StoreOption[];
  batches: BatchOption[];
  action: TransferAction;
}) {
  const [fromStoreId, setFromStoreId] = useState(defaultFromStoreId ?? "");
  const availableBatches = batches.filter((batch) => batch.storeId === fromStoreId);
  return (
    <ActionForm action={action} submitLabel={locale === "sw" ? "Rekodi uhamisho wa bidhaa" : "Record stock transfer"} className="mt-4 space-y-3">
      <div>
        <label className="field-label">{locale === "sw" ? "Kutoka stoo" : "From store"}</label>
        <select name="fromStoreId" required className="field" value={fromStoreId} onChange={(event) => setFromStoreId(event.target.value)}>
          <option value="">{locale === "sw" ? "Chagua stoo ya mwanzo" : "Select source store"}</option>
          {stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
        </select>
      </div>
      <div>
        <label className="field-label">{locale === "sw" ? "Kwenda stoo" : "To store"}</label>
        <select name="toStoreId" required className="field" defaultValue="">
          <option value="">{locale === "sw" ? "Chagua stoo ya mwisho" : "Select destination store"}</option>
          {stores.filter((store) => store.id !== fromStoreId).map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
        </select>
      </div>
      <div>
        <label className="field-label">{locale === "sw" ? "Batch ya bidhaa" : "Product batch"}</label>
        <select name="batchId" required className="field" defaultValue="" disabled={!fromStoreId || availableBatches.length === 0}>
          <option value="">{!fromStoreId ? (locale === "sw" ? "Chagua stoo ya mwanzo kwanza" : "Select the source store first") : availableBatches.length ? (locale === "sw" ? "Chagua batch inayopatikana" : "Select available batch") : (locale === "sw" ? "Hakuna bidhaa kwenye stoo hii" : "No available stock in this store")}</option>
          {availableBatches.map((batch) => (
            <option key={batch.batchId} value={batch.batchId}>
              {batch.product} · {batch.sku} · {batch.batchNumber} · {locale === "sw" ? "Mwisho wa matumizi" : "Exp"} {batch.expiryDate} · {locale === "sw" ? "Iliyopo" : "Available"}: {Number(batch.quantity).toLocaleString()} {batch.unit}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="field-label">{locale === "sw" ? "Kiasi cha kuhamisha" : "Quantity to transfer"}</label>
        <input name="quantity" type="number" min="0.001" step="0.001" required className="field" placeholder="0.000" />
      </div>
      <div>
        <label className="field-label">{locale === "sw" ? "Sababu (si lazima)" : "Reason (optional)"}</label>
        <input name="reason" maxLength={500} className="field" placeholder={locale === "sw" ? "Kupeleka bidhaa kwenye tawi / duka" : "Restocking branch / shop"} />
      </div>
      <p className="text-xs text-slate-500">{locale === "sw" ? "Ni batch zenye bidhaa zilizopo kwenye stoo uliyochagua ndizo zinazoonyeshwa." : "Only batches with available stock in the selected source store are shown."}</p>
    </ActionForm>
  );
}
