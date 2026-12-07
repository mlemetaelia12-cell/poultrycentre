"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Package, ShoppingCart, X } from "lucide-react";

type Step = { title: string; description: string; icon: typeof BookOpen };

export function FirstRunGuide({ userId, language }: { userId: string; language: "en" | "sw" }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const sw = language === "sw";
  const steps: Step[] = [
    { title: sw ? "Karibu kwenye workspace yako" : "Welcome to your workspace", description: sw ? "Hapa ndipo unasimamia shughuli za biashara. Tumia menyu kufungua sehemu unayohitaji; unaweza kuruka mwongozo huu wakati wowote." : "This is your business workspace. Use the menu to open the area you need, and skip this guide whenever you like.", icon: BookOpen },
    { title: sw ? "Bidhaa na stoo" : "Products and inventory", description: sw ? "Sajili bidhaa, pokea manunuzi, fuatilia batch numbers, stock iliyobaki na tarehe za mwisho wa matumizi." : "Register products, receive purchases, and track batch numbers, remaining quantities and expiry dates.", icon: Package },
    { title: sw ? "Mauzo na POS" : "Sales and POS", description: sw ? "Tafuta bidhaa kwa jina, SKU au barcode. Ongeza bidhaa kwenye oda, rekodi malipo na fuatilia mauzo." : "Find products by name, SKU or barcode. Add items to an order, record payments and track sales.", icon: ShoppingCart },
    { title: sw ? "Tayari kuanza" : "You're ready to begin", description: sw ? "Tumia Dashboard kuona muhtasari, alerts na taarifa muhimu. Unaweza kufungua mwongozo huu tena kupitia sehemu ya Help." : "Use the Dashboard for business summaries, alerts and important updates. You can reopen this guide from Help.", icon: CheckCircle2 },
  ];
  useEffect(() => {
    try {
      setOpen(window.localStorage.getItem(`poultry-centre-guide:${userId}`) !== "completed");
    } catch {
      setOpen(false);
    }
  }, [userId]);
  function finish() {
    try { window.localStorage.setItem(`poultry-centre-guide:${userId}`, "completed"); } catch {}
    setOpen(false);
  }
  if (!open) return null;
  const current = steps[step];
  const Icon = current.icon;
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/35 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) finish(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="first-run-title" className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <span className="text-[11px] font-extrabold uppercase tracking-[.14em] text-emerald-800">{sw ? "Mwongozo wa mwanzo" : "Quick start guide"}</span>
          <button type="button" onClick={finish} aria-label={sw ? "Ruka mwongozo" : "Skip guide"} className="rounded-full p-2 text-slate-400 hover:bg-slate-100"><X size={17}/></button>
        </div>
        <div className="p-6">
          <div className="mb-5 grid size-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-800"><Icon size={27}/></div>
          <p className="text-[11px] font-bold text-slate-400">{step + 1} / {steps.length}</p>
          <h2 id="first-run-title" className="mt-2 text-xl font-extrabold tracking-tight text-slate-900">{current.title}</h2>
          <p className="mt-3 text-sm leading-7 text-slate-600">{current.description}</p>
          <div className="mt-6 flex gap-1.5" aria-label={sw ? "Hatua za mwongozo" : "Guide progress"}>
            {steps.map((item, index) => <span key={item.title} className={`h-1.5 flex-1 rounded-full ${index <= step ? "bg-emerald-700" : "bg-slate-100"}`} />)}
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-4">
          <button type="button" onClick={finish} className="text-xs font-semibold text-slate-500 hover:text-slate-800">{sw ? "Ruka" : "Skip"}</button>
          <div className="flex gap-2">
            {step > 0 && <button type="button" onClick={() => setStep((value) => value - 1)} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"><ArrowLeft size={14}/>{sw ? "Nyuma" : "Back"}</button>}
            <button type="button" onClick={() => step === steps.length - 1 ? finish() : setStep((value) => value + 1)} className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-emerald-800 px-4 text-xs font-bold text-white hover:bg-emerald-900">{step === steps.length - 1 ? (sw ? "Maliza" : "Finish") : (sw ? "Endelea" : "Next")} {step !== steps.length - 1 && <ArrowRight size={14}/>}</button>
          </div>
        </div>
      </section>
    </div>
  );
}
