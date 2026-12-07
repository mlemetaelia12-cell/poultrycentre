"use client";

import { useActionState, useCallback, useEffect, useMemo, useState } from "react";
import type { ActionState } from "@/lib/actions";
import { createSaleAction, saveDraftOrderAction, requestDiscountApprovalAction, getDiscountApprovalStatusAction } from "@/lib/actions";
import { money } from "@/lib/format";
import type { Locale } from "@/i18n/messages";
import { t } from "@/i18n/messages";

type Unit = { unitName: string; barcode: string | null; baseQuantity: string; retailPrice: string | null; wholesalePrice: string | null };
type Product = { id: string; sku: string; barcode: string | null; name: string; baseUnit: string; retailPrice: string; wholesalePrice: string; minimumPrice: string; popularRank?: number; units: Unit[] };
type Customer = { id: string; name: string; phone: string | null; creditLimit: string };
type Store = { id: string; name: string; storeType: string };
type CartLine = { productId: string; productName: string; unitName: string; quantity: number; unitPrice: number; baseQuantity: number };
type Payment = { method: string; amount: string; reference: string };
type InitialDraft = {
  id: string;
  customerId: string | null;
  saleType: "retail" | "wholesale";
  discount: string;
  notes: string;
  items: CartLine[];
};

const paymentOptions = [{ value: "cash", en: "Cash", sw: "Taslimu" }, { value: "mpesa", en: "M-Pesa", sw: "M-Pesa" }, { value: "mixx", en: "Mixx by Yas", sw: "Mixx by Yas" }, { value: "airtel_money", en: "Airtel Money", sw: "Airtel Money" }, { value: "halopesa", en: "HaloPesa", sw: "HaloPesa" }, { value: "bank_transfer", en: "Bank transfer", sw: "Benki" }];

export function PosForm({ products, customers, stores, locale = "en", role, initialDraft }: { products: Product[]; customers: Customer[]; stores: Store[]; locale?: Locale; role: "owner" | "manager" | "cashier" | "stock_attendant"; initialDraft?: InitialDraft }) {
  const [state, formAction, pending] = useActionState(createSaleAction, {} as ActionState);
  const [approvalState, approvalFormAction, approvalPending] = useActionState(requestDiscountApprovalAction, {} as { error?: string; success?: string; requestId?: string });
  const [approvedRequestId, setApprovedRequestId] = useState("");
  const [approvalStatus, setApprovalStatus] = useState("");
  useEffect(() => {
    if (!approvalState.requestId) return;
    let active = true;
    const check = async () => {
      const result = await getDiscountApprovalStatusAction(approvalState.requestId!);
      if (!active || !result.status) return;
      setApprovalStatus(result.status);
      setApprovedRequestId(result.status === "approved" ? approvalState.requestId! : "");
    };
    void check();
    const timer = setInterval(() => { void check(); }, 4000);
    return () => { active = false; clearInterval(timer); };
  }, [approvalState.requestId]);
  const [draftState, draftFormAction, draftPending] = useActionState(saveDraftOrderAction, {} as ActionState);
  const [draftOrderId, setDraftOrderId] = useState("");
  useEffect(() => { if (draftState.draftOrderId) setDraftOrderId(draftState.draftOrderId); }, [draftState.draftOrderId]);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  useEffect(() => { if (!idempotencyKey) setIdempotencyKey(crypto.randomUUID()); }, [idempotencyKey]);
  useEffect(() => {
    if (!state.success) return;
    setCart([]);
    setPayments([{ method: "cash", amount: "", reference: "" }]);
    setDiscount("0");
    setDiscountReason("");
    setApprovedRequestId(""); setApprovalStatus("");
    setNotes("");
    setCustomerId(""); setNewCustomerName(""); setNewCustomerPhone(""); setNewCustomerCreditLimit("");
    setSaleDate(new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Dar_es_Salaam" }));
    setIdempotencyKey(crypto.randomUUID());
  }, [state.success]);
  const [saleType, setSaleType] = useState<"retail" | "wholesale">("retail");
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [productSearch, setProductSearch] = useState("");
  const matchingProducts = useMemo(() => {
    const query = productSearch.trim().toLocaleLowerCase();
    if (!query) return products;
    return products.filter((product) => [product.name, product.sku, product.barcode ?? "", ...product.units.map((unit) => unit.barcode ?? "")].some((value) => value.toLocaleLowerCase().includes(query)));
  }, [productSearch, products]);
  const selected = products.find((p) => p.id === productId);
  const selectScannedProduct = useCallback((query: string) => {
    const value = query.trim().toLocaleLowerCase();
    if (!value) return;
    const found = products.find((product) => product.name.toLocaleLowerCase() === value || product.barcode?.toLocaleLowerCase() === value || product.sku.toLocaleLowerCase() === value || product.units.some((unit) => unit.barcode?.toLocaleLowerCase() === value));
    if (!found) return;
    setProductId(found.id);
    const matchedUnit = found.units.find((unit) => unit.barcode?.toLocaleLowerCase() === value);
    setUnitName(matchedUnit?.unitName ?? found.baseUnit);
    setProductSearch("");
  }, [products]);
  const [unitName, setUnitName] = useState(selected?.baseUnit ?? "piece");
  const selectedUnit = selected?.units.find((u) => u.unitName === unitName);
  const factor = Number(selectedUnit?.baseQuantity ?? 1);
  const defaultPrice = selectedUnit ? (saleType === "retail" ? selectedUnit.retailPrice : selectedUnit.wholesalePrice) : null;
  const basePrice = Number((saleType === "retail" ? selected?.retailPrice : selected?.wholesalePrice) ?? 0);
  const price = Number(defaultPrice ?? basePrice * factor);
  const [quantity, setQuantity] = useState("1");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerCreditLimit, setNewCustomerCreditLimit] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [saleDate, setSaleDate] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Dar_es_Salaam" }));
  const [discount, setDiscount] = useState("0");
  const [discountReason, setDiscountReason] = useState("");
  const [storeId, setStoreId] = useState(stores.find((store) => store.storeType === "main")?.id ?? stores[0]?.id ?? "");
  const [payments, setPayments] = useState<Payment[]>([{ method: "cash", amount: "", reference: "" }]);
  const [notes, setNotes] = useState("");
  useEffect(() => {
    if (!initialDraft) return;
    setDraftOrderId(initialDraft.id);
    setCart(initialDraft.items);
    setCustomerId(initialDraft.customerId ?? "");
    setSaleType(initialDraft.saleType);
    setDiscount(initialDraft.discount);
    setNotes(initialDraft.notes);
    setPayments([{ method: "cash", amount: "", reference: "" }]);
    setDueDate("");
  }, [initialDraft]);
  const subtotal = useMemo(() => cart.reduce((sum, line) => sum + Math.round(line.quantity * line.unitPrice * 100), 0) / 100, [cart]);
  const total = Math.max(0, subtotal - Math.max(0, Number(discount) || 0));
  const paid = payments.reduce((sum, item) => sum + Math.max(0, Number(item.amount) || 0), 0);
  const due = Math.max(0, total - paid);

  const quickProducts = useMemo(() => [...products].filter((product) => (product.popularRank ?? 0) > 0).sort((a, b) => (a.popularRank ?? 999) - (b.popularRank ?? 999)).slice(0, 6), [products]);

  function quickAdd(product: Product) {
    const unitPrice = Number(saleType === "retail" ? product.retailPrice : product.wholesalePrice);
    if (unitPrice <= 0) return;
    setCart((current) => {
      const index = current.findIndex((line) => line.productId === product.id && line.unitName === product.baseUnit && line.unitPrice === unitPrice);
      if (index >= 0) return current.map((line, i) => i === index ? { ...line, quantity: line.quantity + 1, baseQuantity: line.baseQuantity + 1 } : line);
      return [...current, { productId: product.id, productName: product.name, unitName: product.baseUnit, quantity: 1, unitPrice, baseQuantity: 1 }];
    });
  }

  function addLine() {
    if (!selected || Number(quantity) <= 0 || price <= 0) return;
    const qty = Number(quantity);
    const existingIndex = cart.findIndex((line) => line.productId === selected.id && line.unitName === unitName && line.unitPrice === price);
    if (existingIndex >= 0) setCart((current) => current.map((line, i) => i === existingIndex ? { ...line, quantity: line.quantity + qty, baseQuantity: (line.quantity + qty) * factor } : line));
    else setCart((current) => [...current, { productId: selected.id, productName: selected.name, unitName, quantity: qty, unitPrice: price, baseQuantity: qty * factor }]);
    setQuantity("1");
  }

  function changeSaleType(value: "retail" | "wholesale") {
    setSaleType(value);
    setCart([]);
  }
  useEffect(() => {
    if (!approvalState.requestId) return;
    setApprovedRequestId("");
    setApprovalStatus("");
  }, [approvalState.requestId, cart, payments, customerId, newCustomerName, newCustomerPhone, newCustomerCreditLimit, dueDate, saleDate, saleType, discount, notes, storeId]);
  const selectedCustomer = customers.find((customer) => customer.id === customerId);
  const sw = locale === "sw";

  return <form action={formAction} className="min-w-0 space-y-5">
    <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
    <input type="hidden" name="draftOrderId" value={draftOrderId} />
    <input type="hidden" name="items" value={JSON.stringify(cart.map(({ productId, quantity, unitName, unitPrice }) => ({ productId, quantity, unitName, unitPrice })))} />
    <input type="hidden" name="payments" value={JSON.stringify(payments.filter((p) => Number(p.amount) > 0).map((p) => ({ method: p.method, amount: Number(p.amount), reference: p.reference })))} />
    <input type="hidden" name="saleType" value={saleType} /><input type="hidden" name="customerId" value={customerId} /><input type="hidden" name="newCustomerName" value={newCustomerName} /><input type="hidden" name="newCustomerPhone" value={newCustomerPhone} /><input type="hidden" name="newCustomerCreditLimit" value={newCustomerCreditLimit} /><input type="hidden" name="approvalRequestId" value={approvedRequestId} /><input type="hidden" name="storeId" value={storeId} /><input type="hidden" name="dueDate" value={dueDate} /><input type="hidden" name="saleDate" value={saleDate} /><input type="hidden" name="discount" value={discount} /><input type="hidden" name="notes" value={notes} />
    <div className="card grid gap-3 p-4 sm:grid-cols-2"><div><label className="field-label" htmlFor="pos-sale-date">{sw ? "Tarehe ya mauzo" : "Sale date"}</label><p className="mb-1 text-[11px] text-slate-500">{sw ? "Chagua siku ambayo mauzo haya yalifanyika." : "Choose the date this sale actually took place."}</p><input id="pos-sale-date" className="field" type="date" max={new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Dar_es_Salaam" })} value={saleDate} onChange={(event) => setSaleDate(event.target.value)} required /></div><div><label className="field-label" htmlFor="pos-store">{sw ? "Stoo ya mauzo" : "Selling store"}</label><p className="mb-1 text-[11px] text-slate-500">{sw ? "Stock itatolewa kwenye stoo hii." : "Stock will be deducted from this store."}</p>{stores.length === 1 ? <div className="field flex items-center font-bold text-slate-800">{stores[0]?.name ?? "No store selected"}</div> : <select id="pos-store" className="field" value={storeId} onChange={(event) => setStoreId(event.target.value)} required>{stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}</select>}</div></div>\n      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="section-title">{sw ? "Tengeneza mauzo" : "Build sale"}</h2><p className="section-subtitle">{sw ? "Tafuta bidhaa kwa jina, SKU au barcode, kisha ongeza kwenye oda." : "Find a product by name, SKU or barcode, then add it to the order."}</p></div><div className="inline-flex rounded-xl bg-slate-100 p-1"><button type="button" onClick={() => changeSaleType("retail")} className={`rounded-lg px-4 py-2 text-xs font-semibold ${saleType === "retail" ? "bg-white text-forest-800 shadow-sm" : "text-slate-500"}`}>{sw ? "Bei ya rejareja" : "Retail"}</button><button type="button" onClick={() => changeSaleType("wholesale")} className={`rounded-lg px-4 py-2 text-xs font-semibold ${saleType === "wholesale" ? "bg-white text-forest-800 shadow-sm" : "text-slate-500"}`}>{sw ? "Bei ya jumla" : "Wholesale"}</button></div></div>
        <div className="card grid gap-3 p-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
          <div className="min-w-0"><label className="field-label" htmlFor="pos-product-search">{sw ? "Tafuta bidhaa au scan barcode/SKU *" : "Find product or scan barcode/SKU *"}</label><input id="pos-product-search" className="field mb-2" type="search" value={productSearch} onChange={(event) => setProductSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); selectScannedProduct(productSearch); } }} placeholder={sw ? "Andika jina, SKU au scan barcode" : "Type product, SKU or scan barcode"} />{quickProducts.length > 0 && <div className="mt-3"><p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">{sw ? "Bidhaa zinazouzwa mara nyingi" : "Frequently sold"}</p><div className="flex flex-wrap gap-2">{quickProducts.map((product) => <button key={product.id} type="button" onClick={() => quickAdd(product)} className="rounded-lg border border-forest-100 bg-forest-50 px-2.5 py-2 text-left text-[10px] font-semibold text-forest-800 hover:bg-forest-100"><span className="block max-w-28 truncate">{product.name}</span><span className="mt-0.5 block text-[9px] font-medium text-forest-700">{money(Number(saleType === "retail" ? product.retailPrice : product.wholesalePrice))}</span></button>)}</div></div>}<select className="field" value={productId} onChange={(event) => { const next = products.find((item) => item.id === event.target.value); setProductId(event.target.value); setUnitName(next?.baseUnit ?? "piece"); setProductSearch(""); }}><option value="">{sw ? "Chagua bidhaa" : "Select product"}</option>{matchingProducts.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}{!matchingProducts.length && <option value="" disabled>{sw ? "Hakuna bidhaa iliyopatikana" : "No matching product"}</option>}</select></div>
          <div><label className="field-label">{sw ? "Kipimo" : "Unit"}</label><select className="field" value={unitName} onChange={(e) => setUnitName(e.target.value)} disabled={!selected}><option value={selected?.baseUnit}>{selected?.baseUnit}</option>{selected?.units.map((unit) => <option key={unit.unitName} value={unit.unitName}>{unit.unitName} ({unit.baseQuantity} base units)</option>)}</select></div>
          <div><label className="field-label">{sw ? "Idadi" : "Quantity"}</label><input className="field" type="number" min="0.001" step="0.001" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></div>
          <button type="button" onClick={addLine} disabled={!selected || price <= 0} className="min-h-11 rounded-xl bg-forest-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{sw ? "Ongeza bidhaa" : "Add item"}</button>
          <div className="sm:col-span-4"><p className="text-[11px] text-slate-500">{sw ? "Bei ya kipimo:" : "Configured unit price:"} <strong className="text-slate-800">{money(price)}</strong> · {sw ? "Stoo inayotumika kwa kipimo:" : "Base stock required per selected unit:"} {factor}</p></div>
        </div>
        <div className="table-wrap min-w-0 max-w-full"><table className="data-table"><thead><tr><th>{sw ? "Bidhaa" : "Product"}</th><th>{sw ? "Kipimo" : "Unit"}</th><th>{sw ? "Idadi" : "Qty"}</th><th>{sw ? "Bei" : "Unit price"}</th><th>{sw ? "Jumla" : "Total"}</th><th /></tr></thead><tbody>
          {cart.length ? cart.map((line, index) => <tr key={`${line.productId}-${line.unitName}-${index}`}><td className="font-semibold">{line.productName}</td><td>{line.unitName}</td><td>{line.quantity}</td><td>{money(line.unitPrice)}</td><td className="font-semibold">{money(line.quantity * line.unitPrice)}</td><td><button type="button" onClick={() => setCart((current) => current.filter((_, i) => i !== index))} className="text-xs font-semibold text-red-600">{sw ? "Ondoa" : "Remove"}</button></td></tr>) : <tr><td colSpan={6} className="py-12 text-center text-sm text-slate-400">{sw ? "Oda bado haina bidhaa. Ongeza angalau bidhaa moja." : "Basket is empty. Add at least one product."}</td></tr>}
        </tbody></table></div>
      </div>
      <div className="space-y-4">
        <section className="card p-4"><h2 className="section-title">{sw ? "Mteja na malipo" : "Customer & payment"}</h2><div className="mt-4 space-y-3"><div><label className="field-label">{sw ? "Mteja (lazima kwa mauzo ya deni)" : "Customer (required for credit)"}</label><select className="field" value={customerId} onChange={(e) => setCustomerId(e.target.value)}><option value="">{sw ? "Mteja wa kawaida / hakuna deni" : "Walk-in customer / no credit"}</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}{customer.phone ? ` · ${customer.phone}` : ""}</option>)}</select></div>{selectedCustomer && <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">{sw ? "Kikomo cha deni la mteja:" : "Customer credit limit:"} <strong>{money(selectedCustomer.creditLimit)}</strong></p>}{!customerId && <div className="rounded-xl border border-dashed border-forest-200 bg-forest-50/50 p-3 space-y-2"><p className="text-xs font-bold text-forest-800">{sw ? "Mteja mpya (kwa mauzo ya mkopo)" : "New customer (for credit sale)"}</p><input className="field" placeholder={sw ? "Jina la mteja" : "Customer name"} value={newCustomerName} onChange={(e) => setNewCustomerName(e.target.value)} maxLength={180} /><input className="field" placeholder={sw ? "Namba ya simu" : "Phone number"} value={newCustomerPhone} onChange={(e) => setNewCustomerPhone(e.target.value)} maxLength={32} /><input className="field" type="number" min="0" step="0.01" placeholder={sw ? "Kikomo cha deni (TZS)" : "Credit limit (TZS)"} value={newCustomerCreditLimit} onChange={(e) => setNewCustomerCreditLimit(e.target.value)} /><p className="text-[10px] text-slate-500">{sw ? "Jaza taarifa hizi ikiwa mteja hajawahi kusajiliwa. Mfumo atamsajili wakati wa kukamilisha mauzo ya deni." : "Fill these details if this customer is new. They will be saved when you complete the credit sale."}</p></div>}
          <div className="flex items-center justify-between"><h3 className="text-xs font-bold text-slate-700">{sw ? "Gawa malipo" : "Split payments"}</h3><button type="button" onClick={() => setPayments((current) => [...current, { method: "mpesa", amount: "", reference: "" }])} className="text-xs font-semibold text-forest-700">{sw ? "+ Ongeza malipo" : "+ Add payment"}</button></div>
          {payments.map((payment, index) => <div key={index} className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"><select className="field" value={payment.method} onChange={(e) => setPayments((current) => current.map((p, i) => i === index ? { ...p, method: e.target.value } : p))}>{paymentOptions.map((option) => <option key={option.value} value={option.value}>{sw ? option.sw : option.en}</option>)}</select><input className="field" type="number" min="0" step="0.01" placeholder={sw ? "Kiasi" : "Amount"} value={payment.amount} onChange={(e) => setPayments((current) => current.map((p, i) => i === index ? { ...p, amount: e.target.value } : p))} /><button type="button" aria-label="Remove payment" onClick={() => setPayments((current) => current.filter((_, i) => i !== index))} className="px-2 text-xs text-red-600">×</button><input className="field col-span-2 sm:col-span-3 min-w-0" placeholder={sw ? "Namba ya muamala (si lazima)" : "Payment reference (optional)"} value={payment.reference} onChange={(e) => setPayments((current) => current.map((p, i) => i === index ? { ...p, reference: e.target.value } : p))} /></div>)}
          {due > 0 && <div><label className="field-label">{sw ? "Tarehe ya kulipa deni (si lazima)" : "Credit due date (optional)"}</label><input className="field" type="date" min={new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Dar_es_Salaam" })} value={dueDate} onChange={(e) => setDueDate(e.target.value)} /><p className="mt-1 text-[10px] text-slate-500">{sw ? "Weka tarehe ambayo mteja anatarajiwa kulipa deni." : "Set when the customer should clear the outstanding balance."}</p></div>}
          <div>
  <label className="field-label">
    {sw ? "Punguzo (TZS)" : "Discount (TZS)"}
  </label>
  <input
    className="field"
    type="number"
    min="0"
    step="0.01"
    value={discount}
    onChange={(e) => { setDiscount(e.target.value); setApprovedRequestId(""); setApprovalStatus(""); }}
  />
</div>

{Number(discount) > 0 && role === "cashier" && (
  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
    <div>
      <h3 className="text-sm font-bold text-amber-900">{sw ? "Idhini ya punguzo" : "Discount approval"}</h3>
      <p className="mt-1 text-xs text-amber-800">{sw ? "Tuma ombi kwa Owner. Owner ataona taarifa za oda na ataidhinisha kupitia dashboard yake, hata akiwa kwenye simu." : "Send the request to the Owner. They can review and approve it from their dashboard, including on mobile."}</p>
    </div>
    <div><label className="field-label">{sw ? "Sababu ya punguzo" : "Reason for discount"}</label><textarea className="field" name="discountReason" rows={2} value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} maxLength={500} placeholder={sw ? "Eleza kwa nini punguzo linahitajika..." : "Explain why this discount is needed..."}/></div>
    {approvalState.error && <p role="alert" className="text-xs font-semibold text-red-700">{approvalState.error}</p>}
    {approvalState.success && <p className="text-xs font-semibold text-forest-800">{approvalState.success}</p>}
    {approvalStatus === "pending" && <p className="text-xs font-semibold text-amber-900">{sw ? "Ombi limetumwa. Inasubiri Owner..." : "Request sent. Waiting for the Owner..."}</p>}
    {approvalStatus === "declined" && <p className="text-xs font-semibold text-red-700">{sw ? "Ombi limekataliwa. Wasiliana na Owner." : "Request declined. Contact the Owner."}</p>}
    {approvedRequestId && <p className="text-xs font-bold text-emerald-800">{sw ? "Punguzo limeidhinishwa. Sasa unaweza kukamilisha mauzo." : "Discount approved. You can now complete the sale."}</p>}
    {!approvedRequestId && approvalStatus !== "pending" && <button type="submit" formAction={approvalFormAction} disabled={approvalPending || !discountReason.trim() || cart.length === 0} className="min-h-11 rounded-xl bg-amber-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{approvalPending ? (sw ? "Inatuma..." : "Sending...") : (sw ? "Omba idhini ya Owner" : "Request Owner approval")}</button>}
  </div>
)}
          <div><label className="field-label">{t(locale, "deliveryNotes")}</label><textarea className="field" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={locale === "sw" ? "Mfano: Moshi, stendi ya mabasi; tuma kwa basi la saa 10..." : "Example: Moshi bus stand; send by the 10 AM bus..."} /><p className="mt-1 text-[10px] leading-4 text-slate-500">{t(locale, "deliveryHelp")}</p></div>
        </div></section>
        
<section
  className="card p-5"
  style={{
    backgroundColor: "#14532D",
    color: "#FFFFFF",
  }}
>
  <div className="flex justify-between text-sm">
    <span style={{ color: "#D1FAE5" }}>{sw ? "Jumla kabla ya punguzo" : "Subtotal"}</span>
    <span style={{ color: "#FFFFFF" }}>{money(subtotal)}</span>
  </div>

  <div className="mt-2 flex justify-between text-sm">
    <span style={{ color: "#D1FAE5" }}>{sw ? "Punguzo" : "Discount"}</span>
    <span style={{ color: "#FFFFFF" }}>− {money(discount)}</span>
  </div>

  <div className="mt-4 border-t border-white/20 pt-4">
    <div className="flex items-end justify-between">
      <span className="text-sm font-semibold" style={{ color: "#FFFFFF" }}>
        {sw ? "Jumla ya kulipa" : "Total due"}
      </span>
      <span className="text-2xl font-extrabold" style={{ color: "#FFFFFF" }}>
        {money(total)}
      </span>
    </div>

    <div className="mt-3 flex justify-between text-xs">
      <span style={{ color: "#D1FAE5" }}>{sw ? "Kiasi kilichoandikwa" : "Amount entered"}</span>
      <span style={{ color: "#FFFFFF" }}>{money(paid)}</span>
    </div>

    <div className="mt-1 flex justify-between text-xs">
      <span style={{ color: "#FDE68A" }}>{sw ? "Salio la mteja" : "Customer balance"}</span>
      <span style={{ color: "#FDE68A" }}>{money(due)}</span>
    </div>
  </div>

  {draftState.error && (
    <p role="alert" className="mt-3 rounded-lg bg-red-100 p-3 text-xs text-red-800">{draftState.error}</p>
  )}
  {draftState.success && (
    <p role="status" className="mt-3 rounded-lg bg-emerald-100 p-3 text-xs text-emerald-800">{draftState.success}</p>
  )}

  {state.error && (
    <p
      role="alert"
      className="mt-4 rounded-lg p-3 text-xs"
      style={{ backgroundColor: "#7F1D1D", color: "#FFFFFF" }}
    >
      {state.error}
    </p>
  )}

  {state.success && (
    <p
      role="status"
      className="mt-4 rounded-lg p-3 text-xs"
      style={{ backgroundColor: "#064E3B", color: "#FFFFFF" }}
    >
      {state.success}
    </p>
  )}

  <>
<button
  type="submit"
  formAction={draftFormAction}
  disabled={draftPending || cart.length === 0 || total <= 0}
  className="mt-4 block min-h-11 w-full rounded-xl border border-white/40 bg-white px-4 text-sm font-bold text-forest-800 disabled:opacity-50"
>
  {draftPending ? (sw ? "Inahifadhi oda..." : "Saving draft...") : (sw ? "Hifadhi oda (Save Draft)" : "Save Draft")}
</button>

<button
  type="submit"
  disabled={
    pending ||
    !idempotencyKey ||
    cart.length === 0 ||
    total <= 0 ||
    paid > total + 0.001 ||
    (due > 0 && !customerId)
  }
  style={{
    display: "block",
    width: "100%",
    minHeight: "52px",
    marginTop: "16px",
    backgroundColor: "#A3E635",
    color: "#14532D",
    WebkitTextFillColor: "#14532D",
    fontSize: "14px",
    fontWeight: 900,
    borderRadius: "12px",
    opacity: 1,
  }}
>
  {pending
    ? (sw ? "Inakamilisha mauzo..." : "Processing sale...")
    : due > 0
      ? (sw ? "Kamilisha mauzo · Rekodi deni" : "Complete sale · Record balance")
      : (sw ? "Kamilisha mauzo" : "Complete sale")}
</button>
</>

  <p
    className="mt-3 text-center text-[10px] leading-4"
    style={{ color: "#D1FAE5" }}
  >
    {sw ? "Stoo itapunguzwa kiotomatiki. Bidhaa zilizo-expire haziwezi kuuzwa." : "Stock is deducted automatically. Expired batches cannot be sold."}
  </p>
</section>

      </div>
    </div>
  </form>;
}




