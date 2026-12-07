"use client";

import { useEffect, useState } from "react";
import { X, ShieldCheck } from "lucide-react";
import { decideDiscountApprovalAction } from "@/lib/actions";
import { money } from "@/lib/format";

type ApprovalItem = { productName: string; quantity: number; unitName: string; unitPrice: number };
type ApprovalRequest = { id: string; cashier: string; subtotal: string; discount: string; reason: string; orderSummary: unknown; createdAt: Date; storeName: string | null };

export function DiscountApprovalPopup({ requests, locale }: { requests: ApprovalRequest[]; locale: "en" | "sw" }) {
  const [open, setOpen] = useState(true);
  const requestKey = requests.map((request) => request.id).join("|");
  useEffect(() => { setOpen(localStorage.getItem("poultry-centre-dismissed-discount-requests") !== requestKey); }, [requestKey]);
  const sw = locale === "sw";
  if (!requests.length || !open) return null;
  return <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/40 p-3 backdrop-blur-[2px] sm:items-center">
    <section role="dialog" aria-modal="true" aria-labelledby="discount-approval-title" className="max-h-[85vh] w-full max-w-xl overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-2xl">
      <header className="flex items-start justify-between gap-3 border-b border-amber-100 bg-amber-50 px-4 py-4 sm:px-5">
        <div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800"><ShieldCheck size={20}/></span><div><h2 id="discount-approval-title" className="text-base font-extrabold text-amber-950">{sw ? "Maombi ya idhini ya punguzo" : "Discount approval requests"}</h2><p className="mt-1 text-xs text-amber-800">{sw ? "Arifa hii inaweza kufungwa; alama ya arifa itaendelea kuonekana hadi uamuzi ufanyike." : "You can close this popup; the notification badge remains until each request is resolved."}</p></div></div>
        <button type="button" onClick={() => { setOpen(false); localStorage.setItem("poultry-centre-dismissed-discount-requests", requestKey); }} aria-label={sw ? "Funga" : "Close"} className="grid size-9 shrink-0 place-items-center rounded-lg border border-amber-200 bg-white text-slate-600 hover:bg-amber-100"><X size={18}/></button>
      </header>
      <div className="max-h-[65vh] space-y-3 overflow-y-auto p-4 sm:p-5">
        {requests.map((request) => {
          const items = Array.isArray(request.orderSummary) ? request.orderSummary as ApprovalItem[] : [];
          return <article key={request.id} className="space-y-3 rounded-xl border border-slate-200 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-bold text-slate-900">{request.cashier}</p><p className="text-[11px] text-slate-500">{request.storeName ?? "Main Store"} · {new Date(request.createdAt).toLocaleString(sw ? "sw-TZ" : "en-TZ", { timeZone: "Africa/Dar_es_Salaam" })}</p></div><p className="text-lg font-extrabold text-amber-800">{money(Number(request.discount))}</p></div>
            <p className="text-xs text-slate-600">{sw ? "Jumla kabla ya punguzo:" : "Subtotal:"} <strong>{money(Number(request.subtotal))}</strong></p>
            <p className="text-xs leading-5 text-slate-700">{sw ? "Sababu:" : "Reason:"} {request.reason}</p>
            <ul className="space-y-1 rounded-lg bg-slate-50 p-3">{items.map((item, index) => <li key={index} className="text-xs text-slate-700">{item.productName} · {item.quantity} × {item.unitName} · {money(item.unitPrice)}</li>)}</ul>
            <div className="flex flex-wrap gap-2">
              <form action={decideDiscountApprovalAction}><input type="hidden" name="requestId" value={request.id}/><button name="decision" value="approved" className="min-h-11 rounded-xl bg-forest-700 px-4 py-2 text-xs font-bold text-white">{sw ? "Idhinisha" : "Approve"}</button></form>
              <form action={decideDiscountApprovalAction}><input type="hidden" name="requestId" value={request.id}/><button name="decision" value="declined" className="min-h-11 rounded-xl border border-red-200 px-4 py-2 text-xs font-bold text-red-700">{sw ? "Kataa" : "Decline"}</button></form>
            </div>
          </article>;
        })}
      </div>
    </section>
  </div>;
}
