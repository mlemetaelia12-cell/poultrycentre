"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Check, Clock3, X, XCircle } from "lucide-react";
import { decideDiscountApprovalAction, getPendingDiscountApprovalsAction } from "@/lib/actions";
import { money } from "@/lib/format";

type Request = Awaited<ReturnType<typeof getPendingDiscountApprovalsAction>>[number];

export function DiscountApprovalInbox({ locale = "en" }: { locale?: "en" | "sw" }) {
  const sw = locale === "sw";
  const [requests, setRequests] = useState<Request[]>([]);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const seenIds = useRef<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    try {
      const next = await getPendingDiscountApprovalsAction();
      const hasNewRequest = next.some((request) => !seenIds.current.has(request.id));
      if (hasNewRequest) setOpen(true);
      for (const request of next) seenIds.current.add(request.id);
      setRequests(next);
      if (!next.length) setOpen(false);
    } catch {
      // Keep the last known inbox visible during a temporary connection interruption.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 2500);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function decide(id: string, decision: "approve" | "decline") {
    setBusyId(id);
    setError("");
    const result = await decideDiscountApprovalAction(id, decision);
    setBusyId("");
    if (result.error) {
      setError(result.error);
      await refresh();
      return;
    }
    await refresh();
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative grid size-10 shrink-0 place-items-center rounded-xl bg-white text-amber-800">
            <Bell size={19} />
            {requests.length > 0 && <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white">{requests.length}</span>}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-amber-950">{sw ? "Maombi ya punguzo yanayosubiri" : "Discount requests awaiting approval"}</p>
            <p className="text-xs text-amber-800">{sw ? requests.length ? "Kagua bidhaa na sababu kabla ya kuamua." : "Hakuna ombi jipya kwa sasa." : requests.length ? "Review the order details and reason before deciding." : "No pending requests right now."}</p>
          </div>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="min-h-10 rounded-xl bg-amber-800 px-4 py-2 text-xs font-bold text-white hover:bg-amber-900">
          {sw ? "Fungua maombi" : "Open approvals"}
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-3 sm:p-5" role="dialog" aria-modal="true" aria-labelledby="discount-approval-title">
          <section className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
              <div>
                <h2 id="discount-approval-title" className="text-base font-extrabold text-slate-900">{sw ? "Idhini ya punguzo" : "Discount approval inbox"}</h2>
                <p className="mt-1 text-xs text-slate-500">{sw ? "Unaweza kufunga dirisha; alama ya notification itabaki hadi maombi yashughulikiwe." : "You can close this window. The notification count remains until each request is handled."}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label={sw ? "Funga" : "Close"} className="grid size-9 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"><X size={18} /></button>
            </header>
            <div className="min-h-0 space-y-3 overflow-y-auto p-3 sm:p-5">
              {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-800">{error}</p>}
              {!requests.length ? <div className="rounded-xl bg-slate-50 p-8 text-center"><Check className="mx-auto text-emerald-600" size={24} /><p className="mt-2 text-sm font-semibold text-slate-700">{sw ? "Hakuna maombi yanayosubiri." : "No pending discount requests."}</p></div> : requests.map((request) => {
                const data = request.payload;
                const subtotal = data.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
                return (
                  <article key={request.id} className="rounded-xl border border-slate-200 p-3 sm:p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div><p className="text-sm font-extrabold text-slate-900">{request.cashierName}</p><p className="mt-0.5 text-[11px] text-slate-500">{sw ? "Tarehe ya mauzo" : "Sale date"}: {data.saleDate} · {sw ? "Iliyotumwa" : "Submitted"}: {new Date(request.createdAt).toLocaleString(sw ? "sw-TZ" : "en-TZ", { timeZone: "Africa/Dar_es_Salaam" })}</p></div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-900"><Clock3 size={12} /> {sw ? "Inasubiri" : "Pending"}</span>
                    </div>
                    <div className="mt-3 overflow-x-auto rounded-lg border border-slate-100">
                      <table className="w-full min-w-[420px] text-left text-xs">
                        <thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="px-3 py-2">{sw ? "Bidhaa" : "Product"}</th><th className="px-3 py-2">{sw ? "Kiasi" : "Quantity"}</th><th className="px-3 py-2">{sw ? "Bei" : "Price"}</th><th className="px-3 py-2">{sw ? "Jumla" : "Line total"}</th></tr></thead>
                        <tbody>{data.lines.map((line, index) => <tr key={line.productId + "-" + index} className="border-t border-slate-100"><td className="px-3 py-2 font-semibold text-slate-800">{line.productName}<span className="block text-[10px] font-normal text-slate-500">{line.unitName}</span></td><td className="px-3 py-2 tabular-nums">{line.quantity}</td><td className="px-3 py-2 tabular-nums">{money(line.unitPrice)}</td><td className="px-3 py-2 tabular-nums">{money(line.quantity * line.unitPrice)}</td></tr>)}</tbody>
                      </table>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <div className="rounded-lg bg-slate-50 p-2"><p className="text-[10px] text-slate-500">{sw ? "Kabla ya punguzo" : "Subtotal"}</p><p className="mt-1 font-bold text-slate-800">{money(subtotal)}</p></div>
                      <div className="rounded-lg bg-amber-50 p-2"><p className="text-[10px] text-amber-700">{sw ? "Punguzo" : "Discount"}</p><p className="mt-1 font-bold text-amber-900">{money(data.discount)}</p></div>
                      <div className="rounded-lg bg-slate-50 p-2"><p className="text-[10px] text-slate-500">{sw ? "Baada ya punguzo" : "After discount"}</p><p className="mt-1 font-bold text-slate-800">{money(Math.max(0, subtotal - data.discount))}</p></div>
                      <div className="rounded-lg bg-slate-50 p-2"><p className="text-[10px] text-slate-500">{sw ? "Mteja" : "Customer"}</p><p className="mt-1 break-words font-bold text-slate-800">{data.customer.name ?? (sw ? "Mteja wa kawaida" : "Walk-in")}</p></div>
                    </div>
                    <div className="mt-3 rounded-lg border border-amber-100 bg-amber-50/60 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-amber-800">{sw ? "Sababu ya kuomba punguzo" : "Reason for discount"}</p>
                      <p className="mt-1 text-xs leading-5 text-amber-950">{data.reason}</p>
                    </div>
                    <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                      <button type="button" disabled={busyId === request.id} onClick={() => void decide(request.id, "decline")} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-2 text-xs font-bold text-red-700 disabled:opacity-50"><XCircle size={15} />{sw ? "Kataa" : "Decline"}</button>
                      <button type="button" disabled={busyId === request.id} onClick={() => void decide(request.id, "approve")} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"><Check size={15} />{busyId === request.id ? (sw ? "Inahifadhi..." : "Saving...") : (sw ? "Idhinisha" : "Approve")}</button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
