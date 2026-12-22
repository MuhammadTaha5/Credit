import type { CustomerDetail } from "../types/customers";
import type { CustomerLedgerData, LedgerFilterState } from "../types/ledger";
import { amountToEnglishWords, formatRs } from "./amountInWords";

interface LedgerExportParams {
  customer: CustomerDetail;
  ledger: CustomerLedgerData;
  preparedBy: string;
  filters?: LedgerFilterState;
}

function getSafeFileName(name: string, ext: "csv" | "xls"): string {
  const safeName = name.replace(/[^A-Za-z0-9_-]/g, "_");
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

  return `Ledger_${safeName}_${stamp}.${ext}`;
}

function formatStatementDate(): string {
  return new Date().toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatDueDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportCustomerLedgerCsv({
  customer,
  ledger,
  preparedBy,
}: LedgerExportParams) {
  const closingBalance = Number(ledger.summary.closingBalance);
  const currentBalance = Number(customer.balance);

  const rows: string[][] = [
    ["Khadija's"],
    ["Wholesale Garments — Customer Ledger Statement"],
    [],
    ["Customer", customer.name],
    ...(customer.phone ? [["Phone", customer.phone]] : []),
    ...(customer.address ? [["Address", customer.address]] : []),
    ["Customer ID", `#${customer.id}`],
    [
      "Current Balance",
      `${formatRs(customer.balance)}${currentBalance < 0 ? " (Advance)" : ""}`,
    ],
    [
      "Balance in Words",
      amountToEnglishWords(customer.balance) || "Zero rupees",
    ],
    ["Statement Date", formatStatementDate()],
    ["Prepared by", preparedBy],
    [],
    [
      "Date",
      "Type",
      "Bill / Mode",
      "Invoice No",
      "Description",
      "Debit (Rs)",
      "Credit (Rs)",
      "Balance (Rs)",
      "Due Date",
    ],
    ...ledger.transactions.map((tx) => [
      tx.date,
      tx.type.toUpperCase(),
      tx.billNo || "—",
      tx.invoiceNo || "",
      tx.description || "",
      Number(tx.debit) > 0 ? tx.debit : "",
      Number(tx.credit) > 0 ? tx.credit : "",
      tx.balance,
      tx.dueDate || "",
    ]),
    [],
    [
      "CLOSING BALANCE",
      "",
      "",
      "",
      "",
      "",
      "",
      `${ledger.summary.closingBalance}${closingBalance < 0 ? " (Advance)" : ""}`,
    ],
    [
      "CLOSING BALANCE IN WORDS",
      "",
      "",
      "",
      "",
      "",
      "",
      amountToEnglishWords(ledger.summary.closingBalance) || "Zero rupees",
    ],
  ];

  const csvContent = rows
    .map((cols) =>
      cols.map((col) => `"${String(col).replace(/"/g, '""')}"`).join(",")
    )
    .join("\n");

  const blob = new Blob([`\uFEFF${csvContent}`], {
    type: "text/csv;charset=utf-8;",
  });

  triggerDownload(blob, getSafeFileName(customer.name, "csv"));
}

export function exportCustomerLedgerExcel({
  customer,
  ledger,
  preparedBy,
}: LedgerExportParams) {
  const currentBalance = Number(customer.balance);
  const closingBalance = Number(ledger.summary.closingBalance);
  const statementDate = formatStatementDate();
  const closingWords =
    amountToEnglishWords(ledger.summary.closingBalance) || "Zero rupees";

  const rowsHtml = ledger.transactions
    .map((tx, index) => {
      const isOpening = tx.type === "opening";

      return `
        <tr class="${isOpening ? "opening" : ""}">
          <td>${isOpening ? 0 : index + 1}</td>
          <td>${escapeHtml(tx.date)}</td>
          <td>${escapeHtml(tx.type.toUpperCase())}</td>
          <td>${escapeHtml(tx.billNo || "—")}</td>
          <td>${escapeHtml(tx.invoiceNo || "—")}</td>
          <td>${escapeHtml(tx.description || "")}</td>
          <td class="num">${Number(tx.debit) > 0 ? escapeHtml(formatRs(tx.debit)) : ""}</td>
          <td class="num">${Number(tx.credit) > 0 ? escapeHtml(formatRs(tx.credit)) : ""}</td>
          <td class="num"><b>${escapeHtml(formatRs(tx.balance))}${Number(tx.balance) < 0 ? " (Adv.)" : ""}</b></td>
          <td>${escapeHtml(formatDueDate(tx.dueDate))}</td>
        </tr>`;
    })
    .join("");

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8">
<style>
  body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; color: #222; }
  .title { font-size: 20pt; font-weight: bold; color: #1f6feb; }
  .subtitle { font-size: 11pt; color: #666; margin-top: 2px; }
  .meta { font-size: 10pt; color: #333; margin-top: 2px; }
  .section-title { font-size: 12pt; font-weight: bold; color: #1f6feb; border-bottom: 2px solid #1f6feb; padding-bottom: 4px; margin: 15px 0 10px; }
  table { border-collapse: collapse; width: 100%; }
  table.data th { background: #1f6feb; color: #fff; font-weight: bold; padding: 8px 10px; border: 1px solid #1f6feb; text-align: left; font-size: 10pt; }
  table.data td { padding: 7px 10px; border: 1px solid #d5d9df; vertical-align: top; font-size: 10pt; }
  table.data td.num, table.data th.num { text-align: right; }
  table.data tr.opening { background: #f0f2f5; font-style: italic; color: #555; }
  table.data tfoot td { background: #eef2f7; font-weight: bold; border-top: 2px solid #1f6feb; padding: 10px; }
  .info-table td { padding: 4px 0; border: none; font-size: 10pt; }
  .bal { font-size: 14pt; font-weight: bold; }
  .bal.dr { color: #b3261e; }
  .bal.cr { color: #1e7a34; }
  .words-box { background: #f8f9fc; border: 1px solid #e8eaee; padding: 12px 16px; margin-top: 14px; }
  .words-label { font-size: 9pt; color: #888; text-transform: uppercase; letter-spacing: .5px; font-weight: bold; }
  .words-value { font-size: 12pt; font-weight: bold; margin-top: 4px; color: #222; }
  .footer { font-size: 9pt; color: #888; text-align: center; margin-top: 20px; border-top: 1px solid #ddd; padding-top: 10px; }
</style>
</head>
<body>
  <table cellpadding="0" cellspacing="0" border="0" style="margin-bottom:16px;width:100%">
    <tr>
      <td style="vertical-align:middle">
        <div class="title">Khadija's</div>
        <div class="subtitle">Wholesale Garments — Customer Ledger Statement</div>
      </td>
      <td style="text-align:right;vertical-align:top">
        <div class="meta"><b>Statement Date:</b> ${escapeHtml(statementDate)}</div>
        <div class="meta"><b>Prepared by:</b> ${escapeHtml(preparedBy)}</div>
      </td>
    </tr>
  </table>

  <div class="section-title">Customer Details</div>
  <table cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td style="width:60%;vertical-align:top">
        <table class="info-table">
          <tr><td style="width:90px;color:#666">Name</td><td><b>${escapeHtml(customer.name)}</b></td></tr>
          ${customer.phone ? `<tr><td style="color:#666">Phone</td><td>${escapeHtml(customer.phone)}</td></tr>` : ""}
          ${customer.address ? `<tr><td style="color:#666">Address</td><td>${escapeHtml(customer.address)}</td></tr>` : ""}
          <tr><td style="color:#666">Customer ID</td><td>#${customer.id}</td></tr>
        </table>
      </td>
      <td style="text-align:right;vertical-align:top">
        <div style="color:#666;font-size:9pt;text-transform:uppercase;letter-spacing:.5px">Current Balance</div>
        <div class="bal ${currentBalance > 0 ? "dr" : currentBalance < 0 ? "cr" : ""}">
          ${escapeHtml(formatRs(customer.balance))}${currentBalance < 0 ? " (Advance)" : ""}
        </div>
      </td>
    </tr>
  </table>

  <div class="section-title">Ledger Details</div>
  <table class="data" cellpadding="0" cellspacing="0" border="1">
    <thead>
      <tr>
        <th style="width:30px">#</th>
        <th style="width:80px">Date</th>
        <th style="width:70px">Type</th>
        <th>Bill / Mode</th>
        <th>Invoice No</th>
        <th>Description</th>
        <th class="num" style="width:95px">Debit</th>
        <th class="num" style="width:95px">Credit</th>
        <th class="num" style="width:105px">Balance</th>
        <th style="width:90px">Due Date</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="8" class="num">CLOSING BALANCE</td>
        <td class="num">${escapeHtml(formatRs(ledger.summary.closingBalance))}${closingBalance < 0 ? " (Adv.)" : ""}</td>
        <td></td>
      </tr>
    </tfoot>
  </table>

  <div class="words-box">
    <div class="words-label">Closing Balance (in words)</div>
    <div class="words-value">${escapeHtml(closingWords)}</div>
  </div>

  <div class="footer">
    Generated on ${escapeHtml(statementDate)} · Khadija's · Computer-generated statement.
  </div>
</body>
</html>`;

  const blob = new Blob([html], {
    type: "application/vnd.ms-excel;charset=utf-8;",
  });

  triggerDownload(blob, getSafeFileName(customer.name, "xls"));
}

function formatPrintPkr(value: string | number): string {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return "0";
  const neg = num < 0;
  const abs = Math.abs(num);
  const hasPaise = Math.round(abs * 100) % 100 !== 0;
  const formatted = abs.toLocaleString("en-IN", {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  });
  return `${neg ? "-" : ""}${formatted}`;
}

export function printCustomerLedger({
  customer,
  ledger,
  preparedBy,
  filters,
}: LedgerExportParams) {
  const printWindow = window.open("", "_blank", "width=960,height=800");
  if (!printWindow) {
    window.print();
    return;
  }

  const logoUrl = `${window.location.origin}/logo.png`;
  const closingBalance = Number(ledger.summary.closingBalance);
  const totalDebit = Number(ledger.summary.totalDebit);
  const totalCredit = Number(ledger.summary.totalCredit);
  const openingBal = filters?.from
    ? closingBalance - totalDebit + totalCredit
    : Number(customer.openingBalance);
  const closingSummaryCard = `
    <div class="sum-item closing">
      <div class="sum-label">Closing Balance</div>
      <div class="sum-value ${closingBalance > 0 ? "dr" : closingBalance < 0 ? "cr" : ""}">
        <span class="curr">Rs</span>${escapeHtml(formatPrintPkr(Math.abs(closingBalance)))}${closingBalance < 0 ? " CR" : ""}
      </div>
    </div>`;
  const summaryHtml = `
    <div class="summary-grid${filters ? " summary-grid--closing-only" : ""}">
      ${filters
        ? ""
        : `<div class="sum-item">
            <div class="sum-label">Opening Balance</div>
            <div class="sum-value"><span class="curr">Rs</span>${escapeHtml(formatPrintPkr(Math.abs(openingBal)))}${openingBal < 0 ? " CR" : ""}</div>
          </div>
          <div class="sum-item">
            <div class="sum-label">Total Debit (Bills)</div>
            <div class="sum-value"><span class="curr">Rs</span>${escapeHtml(formatPrintPkr(totalDebit))}</div>
          </div>
          <div class="sum-item">
            <div class="sum-label">Total Credit (Payments + Discounts)</div>
            <div class="sum-value"><span class="curr">Rs</span>${escapeHtml(formatPrintPkr(totalCredit))}</div>
          </div>`}
      ${closingSummaryCard}
    </div>`;

  const closingWordsBase =
    amountToEnglishWords(ledger.summary.closingBalance) || "Zero rupees";
  const closingWords =
    closingBalance < 0
      ? `${closingWordsBase} (in advance)`
      : `${closingWordsBase} only`;

  const issuedDate = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const generatedAt = formatStatementDate();

  const rowsHtml =
    ledger.transactions.length === 0
      ? `<tr><td colspan="7" style="text-align:center;color:#64748b;padding:24px;font-style:italic">No transactions in the selected period.</td></tr>`
      : ledger.transactions
          .map((tx, index) => {
            const isOpening = tx.type === "opening";
            const isCredit = tx.type === "credit";
            const debitNum = Number(tx.debit);
            const creditNum = Number(tx.credit);

            return `
        <tr class="${isOpening ? "opening" : ""}">
          <td class="center">${isOpening ? 0 : index + 1}</td>
          <td class="date">${escapeHtml(formatDueDate(tx.date))}</td>
          <td><span class="type-tag ${tx.type}">${escapeHtml(
              isOpening
                ? "Opening Balance"
                : isCredit
                  ? "Credit"
                  : tx.type === "discount"
                    ? "Discount"
                    : "Payment"
            )}</span></td>
          <td>${escapeHtml(tx.billNo || "—")}</td>
          <td class="num amount-debit">${debitNum > 0 ? escapeHtml(formatPrintPkr(debitNum)) : ""}</td>
          <td class="num amount-credit">${creditNum > 0 ? escapeHtml(formatPrintPkr(creditNum)) : ""}</td>
          <td class="num balance">${escapeHtml(formatPrintPkr(tx.balance))}</td>
        </tr>`;
          })
          .join("");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ledger Statement — ${escapeHtml(customer.name)}</title>
<style>
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
:root {
  --ink: #0f172a; --ink-2: #334155; --ink-3: #64748b;
  --line: #cbd5e1; --line-2: #e2e8f0; --line-soft: #f1f5f9;
  --head-bg: #f1f5f9; --debit: #991b1b; --credit: #166534; --paper: #ffffff;
}
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
  font-size: 13.5px; line-height: 1.5; color: var(--ink);
  background: #e5e7eb; padding: 24px 16px 40px;
}
.actions {
  max-width: 900px; margin: 0 auto 16px; display: flex; gap: 8px; justify-content: flex-end;
}
.actions button {
  padding: 9px 18px; border-radius: 6px; border: 1px solid transparent;
  font-size: 13px; font-weight: 600; cursor: pointer; font-family: inherit;
}
.actions .primary { background: var(--ink); color: #fff; }
.actions .ghost { background: #fff; color: var(--ink); border-color: var(--line); }
.sheet {
  max-width: 900px; margin: 0 auto; background: var(--paper);
  padding: 44px 48px 36px; box-shadow: 0 1px 3px rgba(0,0,0,.08), 0 8px 32px rgba(15,23,42,.06);
}
.doc-header {
  display: flex; justify-content: space-between; align-items: flex-start;
  gap: 32px; padding-bottom: 20px; border-bottom: 2px solid var(--ink); margin-bottom: 24px;
}
.brand { display: flex; align-items: center; gap: 16px; }
.brand .logo { max-height: 64px; max-width: 170px; width: auto; object-fit: contain; }
.brand-name { font-family: Georgia, serif; font-size: 22px; font-weight: 700; color: var(--ink); }
.doc-meta { text-align: right; }
.doc-type { font-family: Georgia, serif; font-size: 18px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; }
.doc-type-sub { font-size: 11px; color: var(--ink-3); font-style: italic; margin-top: 2px; }
.doc-ref-line { font-size: 11px; color: var(--ink-2); margin-top: 10px; }
.info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-bottom: 24px; }
.info-label { font-size: 9.5px; font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: 1.1px; margin-bottom: 8px; padding-bottom: 5px; border-bottom: 1px solid var(--line); }
.info-name { font-size: 16px; font-weight: 700; margin-bottom: 4px; }
.info-line { font-size: 12px; color: var(--ink-2); line-height: 1.65; }
.info-line.muted { color: var(--ink-3); font-size: 11.5px; margin-top: 4px; }
.kv { display: flex; font-size: 12px; line-height: 1.85; }
.kv .k { color: var(--ink-3); width: 92px; font-size: 11.5px; }
.kv .v { color: var(--ink-2); font-weight: 600; }
.summary-grid {
  display: grid; grid-template-columns: repeat(4, 1fr);
  border-top: 1px solid var(--ink); border-bottom: 1px solid var(--ink); margin-bottom: 22px;
}
.summary-grid--closing-only { grid-template-columns: 1fr; }
.sum-item { padding: 14px 16px; border-right: 1px solid var(--line); }
.sum-item:last-child { border-right: 0; }
.sum-label { font-size: 9.5px; font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: 0.7px; margin-bottom: 7px; }
.sum-value { font-variant-numeric: tabular-nums; font-size: 15px; font-weight: 700; }
.sum-value .curr { font-size: 11px; font-weight: 600; color: var(--ink-3); margin-right: 4px; }
.sum-item.closing .sum-value.dr { color: var(--debit); }
.sum-item.closing .sum-value.cr { color: var(--credit); }
table.ledger { width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid var(--line); margin-bottom: 22px; }
table.ledger thead th {
  background: var(--head-bg); padding: 9px 10px; font-size: 9.5px; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.6px; text-align: left;
  border-bottom: 1.5px solid var(--line); border-right: 1px solid var(--line-2);
}
table.ledger thead th.num { text-align: right; }
table.ledger thead th.center { text-align: center; }
table.ledger tbody td { padding: 8px 10px; border-bottom: 1px solid var(--line-2); border-right: 1px solid var(--line-2); }
table.ledger tbody td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
table.ledger tbody td.center { text-align: center; }
table.ledger tbody td.date { white-space: nowrap; font-size: 11.5px; color: var(--ink-2); }
table.ledger tbody td.amount-debit { color: var(--debit); font-weight: 600; }
table.ledger tbody td.amount-credit { color: var(--credit); font-weight: 600; }
table.ledger tbody td.balance { font-weight: 700; }
table.ledger tbody tr.opening { background: var(--line-soft); font-style: italic; color: var(--ink-3); }
table.ledger tfoot td { padding: 11px 10px; background: var(--head-bg); border-top: 1.5px solid var(--line); font-size: 11px; font-weight: 700; }
table.ledger tfoot td.num { text-align: right; font-variant-numeric: tabular-nums; }
.type-tag { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.4px; }
.type-tag.credit { color: #7c2d12; }
.type-tag.payment { color: #14532d; }
.type-tag.opening { color: var(--ink-3); font-style: italic; }
.words-block {
  padding: 14px 0; border-top: 1px solid var(--ink); border-bottom: 1px solid var(--ink);
  display: flex; justify-content: space-between; align-items: center; gap: 24px; margin-bottom: 40px;
}
.words-label { font-size: 9.5px; font-weight: 700; color: var(--ink-3); text-transform: uppercase; letter-spacing: 1.1px; margin-bottom: 5px; }
.words-value { font-family: Georgia, serif; font-size: 15px; font-style: italic; }
.words-amount { font-variant-numeric: tabular-nums; font-size: 17px; font-weight: 700; white-space: nowrap; }
.signatures { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 40px; margin: 54px 0 26px; }
.sig-col { text-align: center; }
.sig-line { border-top: 1px solid var(--ink-2); margin-bottom: 8px; padding-top: 8px; }
.sig-label { font-size: 10.5px; font-weight: 600; color: var(--ink-3); }
.doc-footer { padding-top: 14px; border-top: 1px solid var(--line); font-size: 10px; color: var(--ink-3); }
.footer-meta { display: flex; justify-content: space-between; gap: 20px; flex-wrap: wrap; margin-bottom: 8px; }
.footer-legal { padding-top: 10px; border-top: 1px dashed var(--line); text-align: center; font-style: italic; font-size: 9.5px; }
@page { size: A4; margin: 14mm 12mm 16mm 12mm; }
@media print {
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { background: #fff !important; padding: 0 !important; }
  .sheet { box-shadow: none !important; margin: 0 !important; padding: 0 !important; max-width: 100% !important; }
  .actions { display: none !important; }
}
</style>
</head>
<body>
  <div class="actions">
    <button class="ghost" onclick="window.close()">Close</button>
    <button class="primary" onclick="window.print()">🖨 Print Statement</button>
  </div>
  <div class="sheet">
    <div class="doc-header">
      <div class="brand">
        <img src="${escapeHtml(logoUrl)}" class="logo" alt="Khadija's" onerror="this.style.display='none'">
        <div class="brand-name">Khadija's</div>
      </div>
      <div class="doc-meta">
        <div class="doc-type">Customer Ledger</div>
        <div class="doc-type-sub">Statement of Account</div>
        <div class="doc-ref-line"><b>Issued:</b> ${escapeHtml(issuedDate)}</div>
      </div>
    </div>

    <div class="info-grid">
      <div>
        <div class="info-label">Statement For</div>
        <div class="info-name">${escapeHtml(customer.name)}</div>
        ${customer.phone ? `<div class="info-line">${escapeHtml(customer.phone)}</div>` : ""}
        ${customer.address ? `<div class="info-line">${escapeHtml(customer.address)}</div>` : ""}
        <div class="info-line muted">Account Ref: #${String(customer.id).padStart(4, "0")}</div>
      </div>
      <div>
        <div class="info-label">Statement Details</div>
        <div class="kv"><span class="k">From</span><span class="v">${escapeHtml(filters?.from ? formatDueDate(filters.from) : "Inception")}</span></div>
        <div class="kv"><span class="k">To</span><span class="v">${escapeHtml(filters?.to ? formatDueDate(filters.to) : issuedDate)}</span></div>
        ${filters?.type && filters.type !== "all" ? `<div class="kv"><span class="k">Type</span><span class="v">${escapeHtml(filters.type[0].toUpperCase() + filters.type.slice(1))}</span></div>` : ""}
        <div class="kv"><span class="k">Prepared By</span><span class="v">${escapeHtml(preparedBy)}</span></div>
      </div>
    </div>

    ${summaryHtml}

    <table class="ledger">
      <thead>
        <tr>
          <th style="width:32px" class="center">#</th>
          <th style="width:95px">Date</th>
          <th style="width:110px">Type</th>
          <th>Bill / Reference</th>
          <th style="width:110px" class="num">Debit (Rs)</th>
          <th style="width:110px" class="num">Credit (Rs)</th>
          <th style="width:120px" class="num">Balance (Rs)</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
      <tfoot>
        <tr>
          <td colspan="4" style="text-align:right;padding-right:16px">Closing Balance</td>
          <td class="num">${!filters && totalDebit > 0 ? escapeHtml(formatPrintPkr(totalDebit)) : ""}</td>
          <td class="num">${!filters && totalCredit > 0 ? escapeHtml(formatPrintPkr(totalCredit)) : ""}</td>
          <td class="num"><span style="font-size:10px;color:#64748b;margin-right:4px">Rs</span>${escapeHtml(formatPrintPkr(Math.abs(closingBalance)))}${closingBalance < 0 ? " CR" : ""}</td>
        </tr>
      </tfoot>
    </table>

    <div class="words-block">
      <div>
        <div class="words-label">Amount in Words</div>
        <div class="words-value">${escapeHtml(closingWords)}</div>
      </div>
      <div class="words-amount">Rs ${escapeHtml(formatPrintPkr(Math.abs(closingBalance)))}${closingBalance < 0 ? " CR" : ""}</div>
    </div>

    <div class="signatures">
      <div class="sig-col"><div class="sig-line"></div><div class="sig-label">Customer Signature</div></div>
      <div class="sig-col"><div class="sig-line"></div><div class="sig-label">Prepared By — ${escapeHtml(preparedBy)}</div></div>
      <div class="sig-col"><div class="sig-line"></div><div class="sig-label">Authorized Signatory</div></div>
    </div>

    <div class="doc-footer">
      <div class="footer-meta">
        <div><span><b>Total Entries:</b> ${ledger.transactions.length}</span> &nbsp;&nbsp; <span><b>Currency:</b> PKR</span></div>
        <div><span><b>Generated:</b> ${escapeHtml(generatedAt)}</span></div>
      </div>
      <div class="footer-legal">
        This is a computer-generated statement and does not require a physical signature.
        Please report any discrepancies within 7 days of issuance.
        E.&nbsp;O.&nbsp;E. — Subject to Lahore jurisdiction.
      </div>
    </div>
  </div>
  <script>
    window.addEventListener('load', () => setTimeout(() => window.print(), 300));
  </script>
</body>
</html>`;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}
