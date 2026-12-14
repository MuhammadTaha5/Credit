import type { CustomerDetail } from "../types/customers";
import type { CustomerLedgerData } from "../types/ledger";
import { amountToEnglishWords, formatRs } from "./amountInWords";

interface LedgerExportParams {
  customer: CustomerDetail;
  ledger: CustomerLedgerData;
  preparedBy: string;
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
      "Status",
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
      tx.status || "—",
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
      const statusClass =
        tx.status === "Paid"
          ? "age-paid"
          : tx.status === "Partially Paid"
            ? "age-due"
            : tx.status === "Unpaid"
              ? "age-overdue"
              : "";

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
          <td class="${statusClass}">${escapeHtml(tx.status || "—")}</td>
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
  .age-paid { background: #e7f6ea; color: #1e7a34; font-weight: bold; }
  .age-due { background: #fff8e1; color: #8a5a00; font-weight: bold; }
  .age-overdue { background: #fdecea; color: #b3261e; font-weight: bold; }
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
        <th style="width:100px">Status</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="8" class="num">CLOSING BALANCE</td>
        <td class="num">${escapeHtml(formatRs(ledger.summary.closingBalance))}${closingBalance < 0 ? " (Adv.)" : ""}</td>
        <td colspan="2"></td>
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
