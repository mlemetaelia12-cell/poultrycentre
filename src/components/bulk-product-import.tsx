"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";
import { Download, FileUp, AlertTriangle, CheckCircle2, LoaderCircle } from "lucide-react";
import type { ActionState } from "@/lib/actions";
import { importProductsAction } from "@/lib/product-import-actions";
import { excelDateToIso, readSpreadsheet } from "@/lib/spreadsheet-import";

type Category = { id: string; name: string };
type ImportRow = { row: number; sku: string; barcode: string; name: string; category: string; baseUnit: string; buyingPrice: number; retailPrice: number; wholesalePrice: number; minimumPrice: number; reorderLevel: number; openingStock: number; batchNumber: string; expiryDate: string };
const templateHeaders = ["SKU","Barcode","Product Name","Category","Base Unit","Buying Price","Retail Price","Wholesale Price","Minimum Price","Reorder Level","Opening Stock","Batch Number","Expiry Date"];
const templateRow = ["PC-001","","Layers Mash","Animal Feed","bag","45000","52000","49000","47000","10","50","OPEN-001","2027-12-31"];
function downloadTemplate() {
  const csv = [templateHeaders, templateRow].map((row) => row.map((value) => '"' + value.replace(/"/g, '""') + '"').join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = "poultry-centre-product-template.csv"; link.click(); URL.revokeObjectURL(url);
}
function normalize(value: string) { return value.toLowerCase().replace(/[^a-z0-9]/g, ""); }
function readNumber(value: string, label: string, row: number, errors: string[]) {
  if (!value.trim()) return 0;
  const parsed = Number(value.replace(/,/g, ""));
  if (!Number.isFinite(parsed) || parsed < 0) errors.push("Row " + row + ": " + label + " must be a non-negative number.");
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}
export function BulkProductImport({ categories, existingSkus, existingBarcodes }: { categories: Category[]; existingSkus: string[]; existingBarcodes: string[] }) {
  const [state, formAction, pending] = useActionState(importProductsAction, {} as ActionState);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const categoryMap = useMemo(() => new Map(categories.map((item) => [normalize(item.name), item.id])), [categories]);
  const duplicates = useMemo(() => {
    const skus = new Set<string>(), barcodes = new Set<string>(), found = new Set<number>();
    for (const row of rows) {
      const sku = row.sku.toLowerCase(), barcode = row.barcode.toLowerCase();
      if (skus.has(sku) || existingSkus.includes(sku) || (barcode && (barcodes.has(barcode) || existingBarcodes.includes(barcode)))) found.add(row.row);
      skus.add(sku); if (barcode) barcodes.add(barcode);
    }
    return found;
  }, [rows, existingSkus, existingBarcodes]);
  async function handleFile(file?: File) {
    if (!file) return;
    setRows([]); setErrors([]); setFileName(file.name);
    try {
      const data = await readSpreadsheet(file);
      if (data.length < 2) throw new Error("The file must contain column headings and at least one product.");
      const heading = data[0].map(normalize);
      const aliases: Record<string, string[]> = {
        sku:["sku","productcode","itemcode"], barcode:["barcode","ean"], name:["productname","name","itemname"], category:["category","productcategory"],
        baseUnit:["baseunit","unit","stockunit"], buyingPrice:["buyingprice","costprice","purchaseprice"], retailPrice:["retailprice","sellingprice"],
        wholesalePrice:["wholesaleprice"], minimumPrice:["minimumprice","minprice"], reorderLevel:["reorderlevel","minimumstock"], openingStock:["openingstock","quantity","stock","qty"],
        batchNumber:["batchnumber","batch"], expiryDate:["expirydate","expiry"]
      };
      const positions = Object.fromEntries(Object.entries(aliases).map(([field, names]) => [field, heading.findIndex((item) => names.includes(item))])) as Record<string, number>;
      const required = ["sku","name","baseUnit","buyingPrice","retailPrice","wholesalePrice","minimumPrice"];
      const missing = required.filter((field) => positions[field] < 0);
      if (missing.length) throw new Error("Missing required columns: " + missing.join(", ") + ". Download the template and use its headings.");
      const nextErrors: string[] = [], parsed: ImportRow[] = [];
      for (let index = 1; index < data.length; index++) {
        const cells = data[index], rowNumber = index + 1;
        if (!cells.some((cell) => cell.trim())) continue;
        const get = (field: string) => positions[field] >= 0 ? (cells[positions[field]] ?? "").trim() : "";
        const sku = get("sku"), name = get("name"), baseUnit = get("baseUnit"), openingStock = readNumber(get("openingStock"), "opening stock", rowNumber, nextErrors);
        const batchNumber = get("batchNumber"), expiryDate = excelDateToIso(get("expiryDate"));
        if (!sku || sku.length > 64) nextErrors.push("Row " + rowNumber + ": SKU is required (max 64 characters).");
        if (!name || name.length > 180) nextErrors.push("Row " + rowNumber + ": product name is required (max 180 characters).");
        if (!baseUnit || baseUnit.length > 24) nextErrors.push("Row " + rowNumber + ": base unit is required (max 24 characters).");
        if (openingStock > 0 && !batchNumber) nextErrors.push("Row " + rowNumber + ": batch number is required when opening stock is entered.");
        if (openingStock > 0 && !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) nextErrors.push("Row " + rowNumber + ": enter expiry date as YYYY-MM-DD for opening stock.");
        const buyingPrice = readNumber(get("buyingPrice"), "buying price", rowNumber, nextErrors);
        const retailPrice = readNumber(get("retailPrice"), "retail price", rowNumber, nextErrors);
        const wholesalePrice = readNumber(get("wholesalePrice"), "wholesale price", rowNumber, nextErrors);
        const minimumPrice = readNumber(get("minimumPrice"), "minimum price", rowNumber, nextErrors);
        const reorderLevel = readNumber(get("reorderLevel"), "reorder level", rowNumber, nextErrors);
        if (minimumPrice > retailPrice || minimumPrice > wholesalePrice) nextErrors.push("Row " + rowNumber + ": minimum price cannot exceed retail or wholesale price.");
        parsed.push({ row:rowNumber, sku, barcode:get("barcode"), name, category:get("category"), baseUnit, buyingPrice, retailPrice, wholesalePrice, minimumPrice, reorderLevel, openingStock, batchNumber, expiryDate });
      }
      if (!parsed.length) nextErrors.push("No product rows were found.");
      if (parsed.length > 500) nextErrors.push("Maximum 500 products per import. Split the file into smaller files.");
      setRows(parsed); setErrors(nextErrors); setIdempotencyKey(crypto.randomUUID());
    } catch (error) { setRows([]); setErrors([error instanceof Error ? error.message : "Could not read this file."]); }
  }
  const blocked = errors.length > 0 || duplicates.size > 0 || rows.length === 0 || pending;
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4"><div><p className="font-semibold text-forest-900">Download the product template</p><p className="mt-1 text-xs text-slate-600">Open it in Excel, fill in your products, then upload the saved .xlsx or .csv file.</p></div><button type="button" onClick={downloadTemplate} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-forest-700 px-4 text-xs font-bold text-white"><Download size={15}/> Download template</button></div>
    <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-9 text-center hover:border-forest-500 hover:bg-forest-50"><span className="mb-3 rounded-2xl bg-white p-3 text-forest-700 shadow-sm"><FileUp size={25}/></span><span className="text-sm font-bold text-slate-800">Choose Excel or CSV file</span><span className="mt-1 text-xs text-slate-500">.xlsx or .csv · Maximum 500 products per file</span><input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(event) => void handleFile(event.target.files?.[0])}/></label>
    {fileName && <p className="text-xs text-slate-500">Selected file: <strong>{fileName}</strong></p>}
    {errors.length > 0 && <div className="rounded-xl border border-red-200 bg-red-50 p-3"><p className="mb-2 flex items-center gap-2 text-sm font-bold text-red-800"><AlertTriangle size={16}/> Fix these issues before importing</p><ul className="list-inside list-disc space-y-1 text-xs text-red-700">{errors.slice(0,12).map((error,i)=><li key={i}>{error}</li>)}</ul>{errors.length>12 && <p className="mt-2 text-xs text-red-700">And {errors.length-12} more issue(s).</p>}</div>}
    {rows.length > 0 && <section className="overflow-hidden rounded-2xl border border-slate-200"><div className="flex flex-wrap items-center justify-between gap-2 border-b bg-slate-50 px-4 py-3"><div><p className="text-sm font-bold text-slate-800">Import preview</p><p className="text-xs text-slate-500">{rows.length} products found · {duplicates.size} duplicate rows</p></div><span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600">{rows.reduce((sum,row)=>sum+row.openingStock,0).toLocaleString()} opening stock units</span></div><div className="max-h-[440px] overflow-auto"><table className="w-full min-w-[1050px] text-left text-xs"><thead className="sticky top-0 bg-white text-slate-500"><tr>{["Row","SKU","Product","Category","Unit","Buying","Retail","Wholesale","Opening stock","Batch / expiry","Status"].map((item)=><th key={item} className="border-b px-3 py-3 font-semibold">{item}</th>)}</tr></thead><tbody>{rows.map((row)=>{const duplicate=duplicates.has(row.row);return <tr key={row.row} className="border-b last:border-0"><td className="px-3 py-2">{row.row}</td><td className="px-3 py-2 font-mono">{row.sku}</td><td className="px-3 py-2 font-semibold">{row.name}</td><td className="px-3 py-2">{row.category||"—"}</td><td className="px-3 py-2">{row.baseUnit}</td><td className="px-3 py-2">{row.buyingPrice.toLocaleString()}</td><td className="px-3 py-2">{row.retailPrice.toLocaleString()}</td><td className="px-3 py-2">{row.wholesalePrice.toLocaleString()}</td><td className="px-3 py-2">{row.openingStock.toLocaleString()}</td><td className="px-3 py-2">{row.openingStock ? row.batchNumber+" / "+row.expiryDate : "—"}</td><td className="px-3 py-2">{duplicate?<span className="font-bold text-red-600">Duplicate</span>:<span className="font-semibold text-emerald-700">Ready</span>}</td></tr>})}</tbody></table></div><p className="border-t bg-slate-50 px-4 py-2 text-[11px] text-slate-500">Existing SKUs and barcodes are never overwritten. Category names must match an existing category; unmatched names are imported as uncategorized.</p></section>}
    {state.error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
    {state.success && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{state.success}</p>}
    {rows.length > 0 && <form action={formAction} className="flex flex-wrap items-center justify-between gap-3"><input type="hidden" name="items" value={JSON.stringify(rows)}/><input type="hidden" name="idempotencyKey" value={idempotencyKey}/><button disabled={blocked} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-forest-700 px-5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{pending?<><LoaderCircle size={16} className="animate-spin"/> Importing…</>:<><CheckCircle2 size={16}/> Import all {rows.length} products</>}</button><button type="button" onClick={()=>{setRows([]);setErrors([]);setFileName("");setIdempotencyKey(crypto.randomUUID());}} className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-600">Clear file</button></form>}
  </div>;
}
