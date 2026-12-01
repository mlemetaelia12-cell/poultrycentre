"use client";

function columnIndex(reference: string) {
  const letters = reference.match(/^[A-Z]+/i)?.[0]?.toUpperCase() ?? "A";
  let index = 0;
  for (const char of letters) index = index * 26 + char.charCodeAt(0) - 64;
  return index - 1;
}
function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = (["\t", ";", ","].map((candidate) => ({ candidate, count: firstLine.split(candidate).length - 1 })).sort((a, b) => b.count - a.count)[0]?.candidate) ?? ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') { if (quoted && text[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (char === delimiter && !quoted) { row.push(cell.trim()); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) { if (char === "\r" && text[i + 1] === "\n") i++; row.push(cell.trim()); cell = ""; if (row.some((value) => value !== "")) rows.push(row); row = []; }
    else cell += char;
  }
  row.push(cell.trim()); if (row.some((value) => value !== "")) rows.push(row);
  return rows;
}
async function unzipTextEntries(buffer: ArrayBuffer, wanted: string[]) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("This Excel file is not a valid .xlsx workbook.");
  const count = view.getUint16(eocd + 10, true);
  let cursor = view.getUint32(eocd + 16, true);
  const output = new Map<string, string>();
  for (let i = 0; i < count; i++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error("The Excel workbook directory is invalid.");
    const method = view.getUint16(cursor + 10, true), compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true), extraLength = view.getUint16(cursor + 30, true), commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = new TextDecoder().decode(bytes.slice(cursor + 46, cursor + 46 + nameLength));
    if (wanted.includes(name)) {
      const localNameLength = view.getUint16(localOffset + 26, true), localExtraLength = view.getUint16(localOffset + 28, true);
      const start = localOffset + 30 + localNameLength + localExtraLength, compressed = bytes.slice(start, start + compressedSize);
      let raw: Uint8Array;
      if (method === 0) raw = compressed;
      else if (method === 8) {
        if (typeof DecompressionStream === "undefined") throw new Error("Your browser cannot read this Excel file. Save it as CSV and upload again.");
        const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw" as CompressionFormat));
        raw = new Uint8Array(await new Response(stream).arrayBuffer());
      } else throw new Error("This Excel workbook uses an unsupported compression method.");
      output.set(name, new TextDecoder().decode(raw));
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return output;
}
async function parseXlsx(file: File): Promise<string[][]> {
  const buffer = await file.arrayBuffer();
  const entries = await unzipTextEntries(buffer, ["xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/sharedStrings.xml"]);
  const workbook = entries.get("xl/workbook.xml"), relationships = entries.get("xl/_rels/workbook.xml.rels");
  if (!workbook || !relationships) throw new Error("The Excel workbook is missing worksheet information.");
  const parser = new DOMParser(), workbookDoc = parser.parseFromString(workbook, "application/xml"), relDoc = parser.parseFromString(relationships, "application/xml");
  const sheet = workbookDoc.getElementsByTagName("sheet")[0];
  if (!sheet) throw new Error("No worksheet was found in this Excel file.");
  const relationId = sheet.getAttribute("r:id") ?? sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
  const relation = Array.from(relDoc.getElementsByTagName("Relationship")).find((item) => item.getAttribute("Id") === relationId);
  const target = relation?.getAttribute("Target");
  if (!target) throw new Error("Could not locate the first worksheet.");
  const sheetPath = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.?\//, "");
  const sheetXml = (await unzipTextEntries(buffer, [sheetPath])).get(sheetPath);
  if (!sheetXml) throw new Error("Could not read the first worksheet.");
  const sheetDoc = parser.parseFromString(sheetXml, "application/xml"), sharedXml = entries.get("xl/sharedStrings.xml");
  const shared = sharedXml ? Array.from(parser.parseFromString(sharedXml, "application/xml").getElementsByTagName("si")).map((item) => Array.from(item.getElementsByTagName("t")).map((t) => t.textContent ?? "").join("")) : [];
  const rows: string[][] = [];
  for (const rowNode of Array.from(sheetDoc.getElementsByTagName("row"))) {
    const cells: string[] = [];
    for (const cellNode of Array.from(rowNode.getElementsByTagName("c"))) {
      const index = columnIndex(cellNode.getAttribute("r") ?? "A1"), type = cellNode.getAttribute("t");
      const valueNode = cellNode.getElementsByTagName("v")[0];
      let value = valueNode?.textContent ?? "";
      if (type === "s") value = shared[Number(value)] ?? "";
      else if (type === "inlineStr") value = Array.from(cellNode.getElementsByTagName("t")).map((t) => t.textContent ?? "").join("");
      cells[index] = value;
    }
    rows.push(cells.map((value) => value ?? ""));
  }
  return rows.filter((row) => row.some((value) => value.trim() !== ""));
}
export async function readSpreadsheet(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv") || name.endsWith(".txt")) return parseCsv(await file.text());
  if (name.endsWith(".xlsx")) return parseXlsx(file);
  throw new Error("Please upload an Excel .xlsx file or a .csv file.");
}
export function excelDateToIso(value: string): string {
  if (!value.trim()) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
  const serial = Number(value);
  if (Number.isFinite(serial) && serial > 0 && serial < 100000) return new Date(Date.UTC(1899, 11, 30) + serial * 86400000).toISOString().slice(0, 10);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString().slice(0, 10);
}
