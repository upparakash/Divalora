import PDFDocument from "pdfkit";
import { OrderItem } from "../models/index.js";
import { getSettings } from "./settings.js";
import { taxIncluded, splitGst, round2 } from "./tax.js";
import { CURRENCIES } from "../utils/currencies.js";
import { countryName } from "../utils/countries.js";

export const DEFAULT_EXPORT_NOTE = "Supply meant for export under LUT without payment of IGST";

// GST tax invoice for an order whose prices INCLUDE GST. The built-in PDF
// fonts have no ₹ glyph, so amounts are written "INR 1,23,456.00".

// The built-in PDF fonts only cover Western European characters; swap common
// typographic ones and drop anything else rather than print "?" boxes.
// (Names in other scripts need an embedded Unicode font — a future step.)
const pdfSafe = (s) =>
  String(s ?? "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u20B9/g, "INR ")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");

const inr = (n) => `INR ${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (n) => Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}

function threeDigits(n) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? twoDigits(r) : ""].filter(Boolean).join(" ");
}

// International system (million, thousand) for export invoices in other currencies.
const MINOR = { USD: "Cents", EUR: "Cents", GBP: "Pence", AUD: "Cents", CAD: "Cents", SGD: "Cents", NZD: "Cents", HKD: "Cents", AED: "Fils", SAR: "Halalas", QAR: "Dirhams", CHF: "Rappen" };
export function amountInWordsIntl(amount, currency) {
  const units = Math.floor(amount);
  const minor = Math.round((amount - units) * 100);
  const parts = [];
  const billion = Math.floor(units / 1e9);
  const million = Math.floor((units % 1e9) / 1e6);
  const thousand = Math.floor((units % 1e6) / 1000);
  const rest = units % 1000;
  if (billion) parts.push(`${threeDigits(billion)} Billion`);
  if (million) parts.push(`${threeDigits(million)} Million`);
  if (thousand) parts.push(`${threeDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  const name = (CURRENCIES[currency]?.name || currency).replace(/\b\w/g, (c) => c.toUpperCase());
  const plural = /s$/.test(name) || currency === "JPY" ? name : `${name}s`;
  return `${plural} ${parts.join(" ") || "Zero"}${minor && MINOR[currency] ? ` and ${twoDigits(minor)} ${MINOR[currency]}` : ""} Only`;
}

// Indian system: crore, lakh, thousand.
export function amountInWords(amount) {
  const rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  const parts = [];
  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor((rupees % 10000000) / 100000);
  const thousand = Math.floor((rupees % 100000) / 1000);
  const rest = rupees % 1000;
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  const words = parts.join(" ") || "Zero";
  return `Indian Rupees ${words}${paise ? ` and ${twoDigits(paise)} Paise` : ""} Only`;
}

export async function invoicePdf(order) {
  const settings = await getSettings();
  const items = await OrderItem.findAll({ where: { orderId: order.id }, order: [["id", "ASC"]] });
  const rate = Number(order.gstRate);
  const exportOrder = (order.shipTo.country || "IN") !== "IN";
  const currency = order.currency || "INR";
  const money = (n) => `${currency} ${Number(n).toLocaleString(currency === "INR" ? "en-IN" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const buyerState = exportOrder ? `Outside India (${countryName(order.shipTo.country)})` : order.shipTo.state;
  const sellerState = settings.businessState;

  // Each line at what was actually paid for it (its share of any order
  // discount already taken off), so the GST shown is on the real sale value.
  const rows = items.map((i) => {
    const paid = round2(Number(i.lineTotal) - Number(i.discount || 0));
    const tax = taxIncluded(paid, rate);
    const label = `${i.name}${i.colorway ? ` - ${i.colorway}` : ""}${i.size ? `, ${i.size}` : ""}${Number(i.discount) ? `\nList ${num(i.lineTotal)}, discount ${num(i.discount)}` : ""}`;
    return { label: pdfSafe(label), sku: i.sku, hsn: i.hsn || settings.hsnCode || "", qty: i.quantity, taxable: round2(paid - tax), tax, total: paid };
  });
  if (Number(order.shippingFee) > 0) {
    const tax = taxIncluded(Number(order.shippingFee), rate);
    rows.push({ label: "Shipping & handling", sku: "", hsn: "996812", qty: 1, taxable: round2(Number(order.shippingFee) - tax), tax, total: Number(order.shippingFee) });
  }
  const taxable = round2(rows.reduce((s, r) => s + r.taxable, 0));
  const taxTotal = round2(rows.reduce((s, r) => s + r.tax, 0));
  const gst = splitGst(taxTotal, { sellerState, buyerState });

  const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: `Tax Invoice ${order.invoiceNumber}`, Author: settings.legalName || "DIVELORA" } });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

  const W = doc.page.width - 96;
  doc.font("Helvetica-Bold").fontSize(20).text("DIVELORA", 48, 48, { characterSpacing: 4 });
  doc.font("Helvetica-Bold").fontSize(13).text(exportOrder ? "TAX INVOICE - EXPORT" : "TAX INVOICE", 48, 52, { width: W, align: "right" });
  doc.moveDown(1.2);

  const top = doc.y;
  doc.font("Helvetica-Bold").fontSize(9).text("Sold by", 48, top);
  doc.font("Helvetica").fontSize(9);
  doc.text(pdfSafe(settings.legalName || "DIVELORA"), 48, doc.y, { width: W / 2 - 10 });
  if (settings.businessAddress) doc.text(pdfSafe(settings.businessAddress), { width: W / 2 - 10 });
  if (settings.businessState) doc.text(`State: ${settings.businessState}`);
  doc.text(`GSTIN: ${settings.gstin || "-"}`);
  if (exportOrder && settings.iecCode) doc.text(`IEC: ${pdfSafe(settings.iecCode)}`);
  const leftBottom = doc.y;

  const meta = [
    ["Invoice no.", order.invoiceNumber || "—"],
    ["Invoice date", new Date(order.invoiceDate || order.placedAt || order.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })],
    ["Order no.", order.number],
    ["Payment", order.paymentMethod === "cod" ? "Cash on Delivery" : "Prepaid (online)"],
    ["Place of supply", pdfSafe(buyerState)],
    ...(exportOrder
      ? [
          ["Currency", currency],
          ...(currency !== "INR" ? [["Exchange rate", `1 ${currency} = INR ${Number(order.fxRate).toLocaleString("en-IN", { maximumFractionDigits: 4 })}`]] : []),
          ["LUT / bond no.", pdfSafe(settings.lutNumber || "-")],
        ]
      : []),
  ];
  let y = top;
  for (const [k, v] of meta) {
    doc.font("Helvetica-Bold").text(k, 48 + W / 2, y, { width: 90 });
    doc.font("Helvetica").text(v, 48 + W / 2 + 90, y, { width: W / 2 - 90 });
    y = doc.y + 2;
  }
  doc.y = Math.max(leftBottom, y) + 14;

  const a = order.shipTo;
  doc.font("Helvetica-Bold").text("Bill & ship to", 48);
  const cityLine = [a.city, [a.state, a.pincode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  doc.font("Helvetica").text(pdfSafe([a.fullName, a.line1, a.line2, a.landmark, cityLine, exportOrder ? countryName(a.country) : null, a.phone].filter(Boolean).join("\n")), { width: W / 2 });
  doc.moveDown(1);

  // Items table
  const cols = [
    { k: "label", t: "Item", w: 170 },
    { k: "hsn", t: "HSN/SAC", w: 55 },
    { k: "qty", t: "Qty", w: 30, a: "right" },
    { k: "taxable", t: "Taxable value", w: 85, a: "right", f: num },
    { k: "tax", t: exportOrder ? "IGST 0%" : `GST ${rate}%`, w: 75, a: "right", f: num },
    { k: "total", t: "Total", w: W - 415, a: "right", f: num },
  ];
  const drawRow = (r, bold) => {
    const yy = doc.y;
    let x = 48;
    let h = 0;
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(8.5);
    for (const c of cols) {
      const val = c.f && typeof r[c.k] === "number" ? c.f(r[c.k]) : String(r[c.k] ?? "");
      doc.text(val, x + 3, yy + 4, { width: c.w - 6, align: c.a || "left" });
      h = Math.max(h, doc.y - yy);
      x += c.w;
    }
    doc.y = yy + h + 4;
    doc.moveTo(48, doc.y).lineTo(48 + W, doc.y).strokeColor("#cccccc").lineWidth(0.5).stroke();
  };
  doc.moveTo(48, doc.y).lineTo(48 + W, doc.y).strokeColor("#000000").lineWidth(0.8).stroke();
  drawRow(Object.fromEntries(cols.map((c) => [c.k, c.t])), true);
  for (const r of rows) drawRow({ ...r, label: r.sku ? `${r.label}\nSKU ${r.sku}` : r.label });

  doc.moveDown(0.8);
  const totals = [
    ["Taxable value", num(taxable)],
    ...(exportOrder
      ? [["IGST @ 0% (export under LUT)", num(0)]]
      : gst.intraState
      ? [
          [`CGST @ ${rate / 2}%`, num(gst.cgst)],
          [`SGST @ ${rate / 2}%`, num(gst.sgst)],
        ]
      : [[`IGST @ ${rate}%`, num(gst.igst)]]),
    ["Invoice total", money(order.total)],
    ...(exportOrder && currency !== "INR" ? [["Equivalent in INR", inr(round2(Number(order.total) * Number(order.fxRate)))]] : []),
  ];
  for (const [k, v] of totals) {
    const last = k === "Invoice total";
    if (k.startsWith("Equivalent")) doc.fillColor("#555555");
    const yy = doc.y;
    doc.font(last ? "Helvetica-Bold" : "Helvetica").fontSize(last ? 10 : 9);
    doc.text(k, 48 + W - 260, yy, { width: 150, align: "right" });
    doc.text(v, 48 + W - 105, yy, { width: 105, align: "right" });
    doc.moveDown(0.3);
    doc.fillColor("#000000");
  }
  doc.moveDown(0.6);
  doc.font("Helvetica").fontSize(8.5).text(`Amount in words: ${currency === "INR" ? amountInWords(Number(order.total)) : amountInWordsIntl(Number(order.total), currency)}`, 48);
  if (exportOrder) {
    doc.font("Helvetica-Bold").text(pdfSafe((settings.exportInvoiceNote || DEFAULT_EXPORT_NOTE).toUpperCase()), 48);
    doc.font("Helvetica").text("Import duties and taxes in the destination country, if any, are payable by the recipient.", 48);
  } else {
    doc.text("Prices are inclusive of GST. Tax is not payable on reverse charge.", 48);
  }
  if (Number(order.discount)) {
    doc.text(pdfSafe(`Discount of ${money(order.discount)} (${order.discountLabel || "offer"}) has been deducted from the item values above.`), 48);
  }
  if (Number(order.refundedAmount)) doc.text(`Refunded: ${money(order.refundedAmount)}`);
  doc.moveDown(2);
  doc.fontSize(8).fillColor("#666666").text("This is a computer-generated invoice and does not require a signature.", 48, doc.y, { width: W, align: "center" });
  doc.end();
  return done;
}
