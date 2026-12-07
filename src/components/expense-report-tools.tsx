"use client";

import { useState } from "react";
import { MessageCircle, Printer } from "lucide-react";

export function ExpenseReportTools({ message, locale }: { message: string; locale: "en" | "sw" }) {
  const sw = locale === "sw";
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");

  function share() {
    let digits = phone.replace(/\D/g, "");
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (digits.startsWith("0")) digits = "255" + digits.slice(1);
    else if (digits.length === 9) digits = "255" + digits;
    if (!/^\d{10,15}$/.test(digits)) {
      setError(sw ? "Weka namba sahihi ya WhatsApp." : "Enter a valid WhatsApp number.");
      return;
    }
    setError("");
    const url = "https://wa.me/" + digits + "?text=" + encodeURIComponent(message);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <label htmlFor="expense-whatsapp-phone" className="field-label">{sw ? "Tuma ripoti WhatsApp kwa namba" : "Send report to WhatsApp number"}</label>
        <input id="expense-whatsapp-phone" type="tel" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="2557XXXXXXXX" className="field" />
        {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
      </div>
      <button type="button" onClick={share} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#15803d] px-4 text-xs font-bold text-white"><MessageCircle size={15} /> {sw ? "Fungua WhatsApp" : "Open WhatsApp"}</button>
      <button type="button" onClick={() => window.print()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"><Printer size={15} /> {sw ? "Chapisha" : "Print"}</button>
      <p className="text-[10px] leading-4 text-slate-500 sm:max-w-40">{sw ? "WhatsApp itafunguka na ujumbe tayari. Bonyeza Send ndani ya WhatsApp." : "WhatsApp opens with a prepared message. Tap Send inside WhatsApp."}</p>
    </div>
  );
}
