import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import {
  createBulkCreditsRequest,
  downloadBulkCreditTemplateRequest,
  previewBulkCreditExcelRequest,
  validateBulkCreditsRequest,
  type BulkCreditBalance,
  type BulkCreditExcelPreview,
  type BulkCreditInput,
  type BulkCreditWarning,
} from "../api/bulkCredits";
import { getCustomersRequest } from "../api/customers";
import { BulkPaymentsEntry } from "../components/BulkPaymentsEntry";
import type { CustomerListItem } from "../types/customers";
import { formatRs } from "../utils/amountInWords";
import { addDaysToDateString, getTodayDateString } from "../utils/date";
import "./BulkEntryPage.css";

type EntryMode = "manual" | "excel";

interface CreditRow {
  id: number;
  customer: CustomerListItem | null;
  customerSearch: string;
  date: string;
  billNo: string;
  invoiceNo: string;
  amount: string;
  description: string;
  dueDate: string;
}

interface ValidatedBatch {
  credits: BulkCreditInput[];
  allowCreditLimitExceeded: boolean;
  balances: BulkCreditBalance[];
  warnings: BulkCreditWarning[];
}

interface CustomerPickerProps {
  row: CreditRow;
  disabled: boolean;
  onChange: (updates: Partial<CreditRow>) => void;
}

function CustomerPicker({ row, disabled, onChange }: CustomerPickerProps) {
  const [results, setResults] = useState<CustomerListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const search = row.customerSearch.trim();
    if (row.customer || search.length < 2) return;

    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setSearchError("");
      void getCustomersRequest({
        page: 1,
        limit: 10,
        search,
        sortBy: "name",
        sortOrder: "asc",
      })
        .then((data) => {
          if (active) {
            setResults(data.customers);
            setOpen(true);
          }
        })
        .catch(() => {
          if (active) {
            setResults([]);
            setSearchError("Unable to search customers. Try again.");
          }
        })
        .finally(() => {
          if (active) {
            setLoading(false);
          }
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [row.customer, row.customerSearch]);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, []);

  return (
    <div className="bulk-customer-picker" ref={wrapperRef}>
      <input
        aria-label="Customer name or phone"
        autoComplete="off"
        disabled={disabled}
        placeholder="Type name or phone..."
        value={row.customer ? `${row.customer.name} · ${row.customer.phone}` : row.customerSearch}
        onChange={(event) => {
          onChange({
            customer: null,
            customerSearch: event.target.value,
          });
          setResults([]);
          setSearchError("");
          setOpen(true);
        }}
        onFocus={() => {
          if (!row.customer && row.customerSearch.trim().length >= 2) {
            setOpen(true);
          }
        }}
      />
      {open && !row.customer && row.customerSearch.trim().length >= 2 && (
        <div className="bulk-customer-options" role="listbox">
          {loading && <div className="bulk-customer-empty">Searching customers…</div>}
          {!loading && searchError && (
            <div className="bulk-customer-empty" role="alert">{searchError}</div>
          )}
          {!loading && !searchError && results.length === 0 && (
            <div className="bulk-customer-empty">No matching customers found.</div>
          )}
          {!loading &&
            results.map((customer) => (
              <button
                key={customer.id}
                type="button"
                role="option"
                className="bulk-customer-option"
                onClick={() => {
                  onChange({
                    customer,
                    customerSearch: `${customer.name} · ${customer.phone}`,
                  });
                  setResults([]);
                  setSearchError("");
                  setOpen(false);
                }}
              >
                <span>{customer.name}</span>
                <small>{customer.phone}</small>
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

function createCreditRow(id: number): CreditRow {
  const today = getTodayDateString();
  return {
    id,
    customer: null,
    customerSearch: "",
    date: today,
    billNo: "",
    invoiceNo: "",
    amount: "",
    description: "",
    dueDate: addDaysToDateString(today, 30),
  };
}

function getValidationErrorRow(
  error: string,
  rows: CreditRow[]
): number | null {
  const billMatch = rows.find(
    (row) => row.billNo.trim() && error.toLowerCase().includes(row.billNo.trim().toLowerCase())
  );
  if (billMatch) return billMatch.id;

  const customerMatch = rows.find(
    (row) =>
      row.customer &&
      (error.toLowerCase().includes(row.customer.name.toLowerCase()) ||
        error.includes(String(row.customer.id)))
  );
  return customerMatch?.id ?? null;
}

function asCreditPayload(rows: CreditRow[]): BulkCreditInput[] {
  return rows.map((row) => ({
    customerId: row.customer!.id,
    date: row.date,
    billNo: row.billNo.trim(),
    invoiceNo: row.invoiceNo.trim() || null,
    amount: row.amount.trim(),
    description: row.description.trim() || null,
    dueDate: row.dueDate || null,
  }));
}

function formatAmount(value: string) {
  const number = Number(value);
  return Number.isFinite(number) ? formatRs(number) : "Rs 0.00";
}

function BalanceSummary({ balances }: { balances: BulkCreditBalance[] }) {
  if (balances.length === 0) return null;

  return (
    <div className="bulk-balance-summary">
      <h3>Projected customer balances</h3>
      <div className="bulk-balance-table-wrap">
        <table className="bulk-balance-table">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Current balance</th>
              <th>New credit</th>
              <th>Projected balance</th>
            </tr>
          </thead>
          <tbody>
            {balances.map((balance) => (
              <tr key={balance.customerId}>
                <td>{balance.customerName}</td>
                <td>{formatAmount(balance.currentBalance)}</td>
                <td>{formatAmount(balance.additionalCredit)}</td>
                <td>{formatAmount(balance.projectedBalance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LimitWarnings({ warnings }: { warnings: BulkCreditWarning[] }) {
  if (warnings.length === 0) return null;
  return (
    <div className="bulk-warning-panel" role="status">
      <AlertCircle size={18} />
      <div>
        <strong>Credit limit exceeded</strong>
        {warnings.map((warning) => (
          <p key={warning.customerId}>
            {warning.customerName}: projected balance{" "}
            {formatAmount(warning.projectedBalance)} exceeds the credit limit{" "}
            {formatAmount(warning.creditLimit)}.
          </p>
        ))}
      </div>
    </div>
  );
}

export function BulkEntryPage() {
  const [searchParams] = useSearchParams();
  const [entryKind, setEntryKind] = useState<"credits" | "payments">(() =>
    searchParams.get("type") === "payment" ? "payments" : "credits"
  );
  const [mode, setMode] = useState<EntryMode>("manual");
  const [rows, setRows] = useState<CreditRow[]>([createCreditRow(1)]);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [nextRowId, setNextRowId] = useState(2);
  const [validatedBatch, setValidatedBatch] = useState<ValidatedBatch | null>(
    null
  );
  const [limitConfirmation, setLimitConfirmation] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [excelPreview, setExcelPreview] = useState<BulkCreditExcelPreview | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const invalidateValidation = () => {
    setValidatedBatch(null);
    setExcelPreview(null);
    setLimitConfirmation("");
    setSuccess("");
  };

  const selectExcelFile = (file: File | null) => {
    if (file && !file.name.toLowerCase().endsWith(".xlsx")) {
      setSelectedFile(null);
      setExcelPreview(null);
      setLimitConfirmation("");
      setError("Only .xlsx Excel workbooks are supported.");
      return;
    }
    if (file && file.size > 5 * 1024 * 1024) {
      setSelectedFile(null);
      setExcelPreview(null);
      setLimitConfirmation("");
      setError("Excel file cannot exceed 5 MB.");
      return;
    }
    setSelectedFile(file);
    setExcelPreview(null);
    setLimitConfirmation("");
    setError("");
    setSuccess("");
  };

  const updateRow = (id: number, updates: Partial<CreditRow>) => {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...updates } : row))
    );
    setRowErrors((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    setError("");
    invalidateValidation();
  };

  const addRow = () => {
    if (rows.length >= 100) {
      setError("A maximum of 100 credit rows is allowed.");
      return;
    }
    setRows((current) => [...current, createCreditRow(nextRowId)]);
    setNextRowId((current) => current + 1);
    setError("");
    invalidateValidation();
  };

  const removeRow = (id: number) => {
    setRows((current) =>
      current.length === 1
        ? [createCreditRow(nextRowId)]
        : current.filter((row) => row.id !== id)
    );
    setNextRowId((current) => current + 1);
    setRowErrors((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    setError("");
    invalidateValidation();
  };

  const validateManualRows = async (allowCreditLimitExceeded: boolean) => {
    setError("");
    setSuccess("");
    setRowErrors({});
    setLimitConfirmation("");

    const localErrors: Record<number, string> = {};
    for (const row of rows) {
      if (!row.customer) localErrors[row.id] = "Choose a customer from the suggestions.";
      else if (!row.date) localErrors[row.id] = "Entry date is required.";
      else if (!row.billNo.trim()) localErrors[row.id] = "Bill number is required.";
      else if (row.billNo.trim().length > 50) localErrors[row.id] = "Bill number cannot exceed 50 characters.";
      else if (!/^\d{1,10}(\.\d{1,2})?$/.test(row.amount.trim()) || Number(row.amount) <= 0) {
        localErrors[row.id] = "Enter a positive amount with up to 2 decimal places.";
      } else if (row.invoiceNo.trim().length > 50) {
        localErrors[row.id] = "Invoice number cannot exceed 50 characters.";
      } else if (row.description.trim().length > 255) {
        localErrors[row.id] = "Description cannot exceed 255 characters.";
      } else if (row.dueDate && row.dueDate < row.date) {
        localErrors[row.id] = "Due date cannot be earlier than entry date.";
      }
    }

    if (Object.keys(localErrors).length > 0) {
      setRowErrors(localErrors);
      setError("Correct the highlighted rows, then validate again.");
      return;
    }

    setBusy(true);
    try {
      const credits = asCreditPayload(rows);
      const result = await validateBulkCreditsRequest(
        credits,
        allowCreditLimitExceeded
      );
      setValidatedBatch({
        credits,
        allowCreditLimitExceeded,
        balances: result.customerBalances,
        warnings: result.warnings,
      });
    } catch (requestError) {
      const message = getApiErrorMessage(
        requestError,
        "Unable to validate these credit entries."
      );
      if (
        message.toLowerCase().includes("projected balance exceeds the credit limit")
      ) {
        setLimitConfirmation(message);
      } else {
        const rowId = getValidationErrorRow(message, rows);
        if (rowId !== null) setRowErrors({ [rowId]: message });
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  };

  const saveManualRows = async () => {
    if (!validatedBatch) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await createBulkCreditsRequest(
        validatedBatch.credits,
        validatedBatch.allowCreditLimitExceeded
      );
      setSuccess(`${result.result.totalCreated} credit entries saved successfully.`);
      setRows([createCreditRow(nextRowId)]);
      setNextRowId((current) => current + 1);
      setValidatedBatch(null);
      setLimitConfirmation("");
    } catch (requestError) {
      setError(
        getApiErrorMessage(requestError, "Unable to save these credit entries.")
      );
      setValidatedBatch(null);
    } finally {
      setBusy(false);
    }
  };

  const previewExcel = async (allowCreditLimitExceeded: boolean) => {
    if (!selectedFile) {
      setError("Choose an .xlsx file to preview.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    setLimitConfirmation("");
    try {
      const preview = await previewBulkCreditExcelRequest(
        selectedFile,
        allowCreditLimitExceeded
      );
      setExcelPreview(preview);
      if (preview.validationError) {
        setLimitConfirmation(preview.validationError);
      } else if (!preview.valid) {
        setError("Some spreadsheet rows need correction before they can be saved.");
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to preview this Excel file."));
      setExcelPreview(null);
    } finally {
      setBusy(false);
    }
  };

  const saveExcelRows = async () => {
    if (!excelPreview?.valid) return;
    const credits = excelPreview.rows
      .map((row) => row.data)
      .filter((credit): credit is BulkCreditInput => credit !== null);
    if (credits.length === 0) {
      setError("The preview did not contain any valid credit entries.");
      return;
    }

    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await createBulkCreditsRequest(
        credits,
        excelPreview.warnings.length > 0
      );
      setSuccess(`${result.result.totalCreated} credit entries saved successfully.`);
      setSelectedFile(null);
      setExcelPreview(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (requestError) {
      setError(
        getApiErrorMessage(requestError, "Unable to save these credit entries.")
      );
      setExcelPreview(null);
    } finally {
      setBusy(false);
    }
  };

  const downloadTemplate = async () => {
    setBusy(true);
    setError("");
    try {
      const blob = await downloadBulkCreditTemplateRequest();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "bulk-credit-template.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      setError(
        getApiErrorMessage(requestError, "Unable to download the Excel template.")
      );
    } finally {
      setBusy(false);
    }
  };

  const changeMode = (nextMode: EntryMode) => {
    setMode(nextMode);
    setExcelPreview(null);
    setValidatedBatch(null);
    setLimitConfirmation("");
    setRowErrors({});
    setError("");
    setSuccess("");
  };

  const totalAmount = rows.reduce((total, row) => {
    const amount = Number(row.amount);
    return total + (Number.isFinite(amount) ? amount : 0);
  }, 0);

  if (entryKind === "payments") {
    return <BulkPaymentsEntry onShowCredits={() => setEntryKind("credits")} />;
  }

  return (
    <div className="bulk-entry-page">
      <header className="bulk-entry-hero">
        <div>
          <h1>
            <Zap size={21} fill="currentColor" />
            Bulk Entry
          </h1>
          <p>Enter multiple credit bills at once — for end-of-day data entry from paper bills.</p>
        </div>
        <div className="bulk-entry-hero-mode">
          <span>MODE</span>
          <strong>Credit Given</strong>
        </div>
      </header>

      <div className="bulk-entry-kind-tabs" aria-label="Entry type">
        <button type="button" className="active" aria-current="page">
          <FileSpreadsheet size={15} />
          Credit Given
        </button>
        <button type="button" onClick={() => setEntryKind("payments")}>
          Payments Received
        </button>
      </div>

      <div className="bulk-entry-mode-tabs" role="tablist" aria-label="Entry method">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "manual"}
          className={mode === "manual" ? "active" : ""}
          onClick={() => changeMode("manual")}
        >
          Manual entry
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "excel"}
          className={mode === "excel" ? "active" : ""}
          onClick={() => changeMode("excel")}
        >
          <FileSpreadsheet size={15} />
          Excel import
        </button>
      </div>

      {mode === "manual" ? (
        <>
          <div className="bulk-entry-toolbar">
            <span className="bulk-entry-row-count">{rows.length} {rows.length === 1 ? "row" : "rows"}</span>
            <button type="button" className="bulk-entry-button" onClick={addRow} disabled={busy || rows.length >= 100}>
              <Plus size={15} /> Add Row
            </button>
            <span className="bulk-entry-toolbar-divider" />
            <button type="button" className="bulk-entry-button bulk-entry-button--template" onClick={downloadTemplate} disabled={busy}>
              <Download size={15} /> Download Template
            </button>
            <button type="button" className="bulk-entry-toolbar-hint" onClick={() => changeMode("excel")}>
              Import Excel
            </button>
            <span className="bulk-entry-customer-note">Choose existing customers by name or phone</span>
          </div>

          <div className="bulk-entry-rows">
            {rows.map((row, index) => (
              <section className="bulk-credit-row" key={row.id}>
                <div className="bulk-credit-row-heading">
                  <span className="bulk-credit-row-number">{index + 1}</span>
                  <span>ROW {index + 1}</span>
                  <button
                    type="button"
                    className="bulk-remove-row"
                    onClick={() => removeRow(row.id)}
                    disabled={busy}
                    aria-label={`Remove row ${index + 1}`}
                  >
                    <X size={14} /> Remove
                  </button>
                </div>
                <div className="bulk-credit-fields">
                  <div className="bulk-field bulk-field--customer">
                    <label>Customer <span>*</span></label>
                    <CustomerPicker
                      row={row}
                      disabled={busy}
                      onChange={(updates) => updateRow(row.id, updates)}
                    />
                  </div>
                  <div className="bulk-field">
                    <label htmlFor={`bulk-date-${row.id}`}>Date <span>*</span></label>
                    <input
                      id={`bulk-date-${row.id}`}
                      type="date"
                      value={row.date}
                      disabled={busy}
                      onChange={(event) => updateRow(row.id, { date: event.target.value })}
                    />
                  </div>
                  <div className="bulk-field">
                    <label htmlFor={`bulk-bill-${row.id}`}>Bill No <span>*</span></label>
                    <input
                      id={`bulk-bill-${row.id}`}
                      value={row.billNo}
                      maxLength={50}
                      placeholder="e.g. 1023"
                      disabled={busy}
                      onChange={(event) => updateRow(row.id, { billNo: event.target.value })}
                    />
                  </div>
                  <div className="bulk-field">
                    <label htmlFor={`bulk-invoice-${row.id}`}>Invoice No</label>
                    <input
                      id={`bulk-invoice-${row.id}`}
                      value={row.invoiceNo}
                      maxLength={50}
                      disabled={busy}
                      onChange={(event) => updateRow(row.id, { invoiceNo: event.target.value })}
                    />
                  </div>
                  <div className="bulk-field">
                    <label htmlFor={`bulk-amount-${row.id}`}>Amount (Rs) <span>*</span></label>
                    <input
                      id={`bulk-amount-${row.id}`}
                      inputMode="decimal"
                      value={row.amount}
                      placeholder="0.00"
                      disabled={busy}
                      onChange={(event) => updateRow(row.id, { amount: event.target.value })}
                    />
                  </div>
                  <div className="bulk-field bulk-field--description">
                    <label htmlFor={`bulk-description-${row.id}`}>Description</label>
                    <input
                      id={`bulk-description-${row.id}`}
                      value={row.description}
                      maxLength={255}
                      placeholder="Optional"
                      disabled={busy}
                      onChange={(event) => updateRow(row.id, { description: event.target.value })}
                    />
                  </div>
                  <div className="bulk-field bulk-field--due-date">
                    <label htmlFor={`bulk-due-date-${row.id}`}>Due Date</label>
                    <input
                      id={`bulk-due-date-${row.id}`}
                      type="date"
                      value={row.dueDate}
                      disabled={busy}
                      onChange={(event) => updateRow(row.id, { dueDate: event.target.value })}
                    />
                  </div>
                </div>
                {rowErrors[row.id] && (
                  <p className="bulk-row-error" role="alert">
                    <AlertCircle size={14} /> {rowErrors[row.id]}
                  </p>
                )}
              </section>
            ))}
          </div>

          <div className="bulk-add-another-wrap">
            <button type="button" className="bulk-entry-button" onClick={addRow} disabled={busy || rows.length >= 100}>
              <Plus size={15} /> Add Another Row
            </button>
          </div>
          <section className="bulk-entry-total">
            <div>
              <span>TOTAL ENTERED</span>
              <strong>{formatRs(totalAmount)}</strong>
            </div>
            <div className="bulk-entry-total-rows">
              <span>ROWS</span>
              <strong>{rows.length}</strong>
            </div>
          </section>
        </>
      ) : (
        <section className="bulk-excel-panel">
          <div className="bulk-excel-intro">
            <div className="bulk-excel-icon"><FileSpreadsheet size={22} /></div>
            <div>
              <h2>Import credit entries from Excel</h2>
              <p>Use the template to add customer phone numbers, bill details, dates, and amounts.</p>
            </div>
            <button type="button" className="bulk-entry-button" onClick={downloadTemplate} disabled={busy}>
              <Download size={15} /> Download Template
            </button>
          </div>
          <div
            className={`bulk-excel-dropzone${selectedFile ? " has-file" : ""}`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = event.dataTransfer.files[0];
              if (file) selectExcelFile(file);
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                selectExcelFile(file);
                if (file && !file.name.toLowerCase().endsWith(".xlsx")) {
                  event.target.value = "";
                } else if (file && file.size > 5 * 1024 * 1024) {
                  event.target.value = "";
                }
              }}
            />
            {selectedFile ? (
              <>
                <FileSpreadsheet size={25} />
                <strong>{selectedFile.name}</strong>
                <span>{(selectedFile.size / 1024).toFixed(0)} KB · Excel workbook</span>
                <button
                  type="button"
                  className="bulk-clear-file"
                  onClick={() => {
                    setSelectedFile(null);
                    setExcelPreview(null);
                    setLimitConfirmation("");
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  aria-label="Remove selected Excel file"
                >
                  <X size={15} />
                </button>
              </>
            ) : (
              <>
                <Upload size={25} />
                <strong>Drop your Excel file here or browse</strong>
                <span>Only .xlsx files, maximum 5 MB</span>
              </>
            )}
          </div>
          <div className="bulk-excel-actions">
            <p>Import by customer phone. Preview checks each row before anything is saved.</p>
            <button
              type="button"
              className="bulk-entry-button bulk-entry-button--primary"
              onClick={() => void previewExcel(false)}
              disabled={busy || !selectedFile}
            >
              <Check size={15} /> {busy ? "Validating…" : "Preview & Validate"}
            </button>
          </div>
          {excelPreview && (
            <div className={`bulk-excel-preview${excelPreview.valid ? " is-valid" : " is-invalid"}`}>
              <div className="bulk-excel-preview-heading">
                {excelPreview.valid ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                <div>
                  <strong>{excelPreview.valid ? "Validation successful" : "Review required"}</strong>
                  <span>
                    {excelPreview.valid
                      ? `${excelPreview.validRows} valid ${excelPreview.validRows === 1 ? "row" : "rows"}`
                      : `${excelPreview.invalidRows} invalid ${excelPreview.invalidRows === 1 ? "row" : "rows"} of ${excelPreview.totalRows}`}
                  </span>
                </div>
              </div>
              {excelPreview.rows.length > 0 && (
                <div className="bulk-balance-table-wrap">
                  <table className="bulk-excel-rows-table">
                    <thead>
                      <tr>
                        <th>Row</th>
                        <th>Customer</th>
                        <th>Phone</th>
                        <th>Bill No</th>
                        <th>Date</th>
                        <th>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {excelPreview.rows.map((row) => (
                        <tr key={row.rowNumber}>
                          <td>{row.rowNumber}</td>
                          <td>{row.customerName || "—"}</td>
                          <td>{row.customerPhone}</td>
                          <td>{row.data?.billNo || "—"}</td>
                          <td>{row.data?.date || "—"}</td>
                          <td>{row.data ? formatAmount(row.data.amount) : "—"}</td>
                          <td>
                            {row.valid ? (
                              <span className="bulk-status-valid">Valid</span>
                            ) : (
                              <span className="bulk-status-invalid">{row.errors.join("; ")}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {excelPreview.validationError && (
                <p className="bulk-limit-error">{excelPreview.validationError}</p>
              )}
              <LimitWarnings warnings={excelPreview.warnings} />
              <BalanceSummary balances={excelPreview.customerBalances} />
            </div>
          )}
        </section>
      )}

      {error && <div className="bulk-message bulk-message--error" role="alert"><AlertCircle size={17} />{error}</div>}
      {success && <div className="bulk-message bulk-message--success" role="status"><CheckCircle2 size={17} />{success}</div>}
      {limitConfirmation && (
        <div className="bulk-limit-confirmation" role="alert">
          <AlertCircle size={19} />
          <div>
            <strong>Credit limit confirmation required</strong>
            <p>{limitConfirmation}</p>
            <span>Override the limit and validate again? This will not save until you press Save.</span>
            <div className="bulk-confirm-actions">
              <button
                type="button"
                className="bulk-entry-button bulk-entry-button--warning"
                disabled={busy}
                onClick={() => {
                  if (mode === "manual") void validateManualRows(true);
                  else void previewExcel(true);
                }}
              >
                Confirm limit override
              </button>
              <button type="button" className="bulk-text-button" onClick={() => setLimitConfirmation("")} disabled={busy}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === "manual" && validatedBatch && (
        <div className="bulk-validation-result">
          <div className="bulk-validation-success">
            <CheckCircle2 size={19} />
            <div>
              <strong>Validation successful</strong>
              <span>{validatedBatch.credits.length} credit {validatedBatch.credits.length === 1 ? "entry is" : "entries are"} ready to save.</span>
            </div>
          </div>
          <LimitWarnings warnings={validatedBatch.warnings} />
          <BalanceSummary balances={validatedBatch.balances} />
        </div>
      )}

      {(mode === "manual" || (mode === "excel" && excelPreview?.valid)) && (
        <footer className="bulk-entry-footer">
          {mode === "manual" ? (
            <>
              {validatedBatch ? (
                <button type="button" className="bulk-entry-button bulk-entry-button--save" onClick={() => void saveManualRows()} disabled={busy}>
                  <CheckCircle2 size={16} /> {busy ? "Saving…" : `Save ${validatedBatch.credits.length} Credit${validatedBatch.credits.length === 1 ? "" : "s"}`}
                </button>
              ) : (
                <button type="button" className="bulk-entry-button bulk-entry-button--primary" onClick={() => void validateManualRows(false)} disabled={busy}>
                  <Check size={16} /> {busy ? "Validating…" : "Validate Entries"}
                </button>
              )}
              <button
                type="button"
                className="bulk-text-button"
                disabled={busy}
                onClick={() => {
                  setRows([createCreditRow(nextRowId)]);
                  setNextRowId((current) => current + 1);
                  setRowErrors({});
                  setError("");
                  setSuccess("");
                  invalidateValidation();
                }}
              >
                Clear
              </button>
            </>
          ) : (
            <button type="button" className="bulk-entry-button bulk-entry-button--save" onClick={() => void saveExcelRows()} disabled={busy}>
              <CheckCircle2 size={16} /> {busy ? "Saving…" : `Save ${excelPreview?.validRows ?? 0} Credit${excelPreview?.validRows === 1 ? "" : "s"}`}
            </button>
          )}
        </footer>
      )}
    </div>
  );
}
