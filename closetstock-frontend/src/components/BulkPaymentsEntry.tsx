import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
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
import {
  confirmBulkPaymentsRequest,
  downloadBulkPaymentTemplateRequest,
  importBulkPaymentsExcelRequest,
  previewBulkPaymentsRequest,
  type BulkPaymentImportResult,
  type BulkPaymentInput,
  type BulkPaymentPreview,
} from "../api/bulkPayments";
import { getApiErrorMessage } from "../api/client";
import { getCustomersRequest } from "../api/customers";
import { PAYMENT_MODES, type PaymentMode } from "../types/payments";
import type { CustomerListItem } from "../types/customers";
import { formatRs } from "../utils/amountInWords";
import { getTodayDateString, validateUploadImage } from "../utils/date";
import "./BulkPaymentsEntry.css";

const MAX_PAYMENT_ROWS = 20;
const MAX_EXCEL_BYTES = 5 * 1024 * 1024;
const AMOUNT_REGEX = /^\d{1,10}(\.\d{1,2})?$/;

interface PaymentRow {
  key: number;
  customer: CustomerListItem | null;
  customerSearch: string;
  date: string;
  amount: string;
  mode: PaymentMode;
  description: string;
  proofFile: File | null;
}

interface CustomerPickerProps {
  row: PaymentRow;
  disabled: boolean;
  onChange: (updates: Partial<PaymentRow>) => void;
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
          if (active) setLoading(false);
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
    <div className="bulk-payment-customer-picker" ref={wrapperRef}>
      <input
        aria-label="Customer name or phone"
        autoComplete="off"
        disabled={disabled}
        placeholder="Type name or phone..."
        value={
          row.customer
            ? `${row.customer.name} · ${row.customer.phone}`
            : row.customerSearch
        }
        onChange={(event) => {
          onChange({ customer: null, customerSearch: event.target.value });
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
        <div className="bulk-payment-customer-options" role="listbox">
          {loading && <div className="bulk-payment-customer-empty">Searching customers…</div>}
          {!loading && searchError && (
            <div className="bulk-payment-customer-empty" role="alert">{searchError}</div>
          )}
          {!loading && !searchError && results.length === 0 && (
            <div className="bulk-payment-customer-empty">No matching customers found.</div>
          )}
          {!loading &&
            results.map((customer) => (
              <button
                key={customer.id}
                type="button"
                role="option"
                className="bulk-payment-customer-option"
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

function createPaymentRow(key: number): PaymentRow {
  return {
    key,
    customer: null,
    customerSearch: "",
    date: getTodayDateString(),
    amount: "",
    mode: "Cash",
    description: "",
    proofFile: null,
  };
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function formatAmount(value: string | number): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? formatRs(amount) : "Rs 0.00";
}

function PaymentProofPicker({
  id,
  file,
  required,
  disabled,
  onChange,
}: {
  id: string;
  file: File | null;
  required: boolean;
  disabled: boolean;
  onChange: (file: File | null, input: HTMLInputElement) => void;
}) {
  return (
    <div className="bulk-payment-proof-picker">
      <label htmlFor={id}>Proof {required ? <span>*</span> : <small>Optional</small>}</label>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled}
        onChange={(event) => onChange(event.target.files?.[0] ?? null, event.currentTarget)}
      />
      <small>{file ? file.name : "JPG, PNG or WEBP · max 5 MB"}</small>
    </div>
  );
}

export function BulkPaymentsEntry({
  onShowCredits,
}: {
  onShowCredits: () => void;
}) {
  const [mode, setMode] = useState<"manual" | "excel">("manual");
  const [rows, setRows] = useState<PaymentRow[]>([createPaymentRow(1)]);
  const [nextKey, setNextKey] = useState(2);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<BulkPaymentImportResult | null>(null);
  const [importProofFiles, setImportProofFiles] = useState<Record<string, File>>({});
  const [preview, setPreview] = useState<BulkPaymentPreview | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const invalidatePreview = () => {
    setPreview(null);
    setError("");
    setSuccess("");
  };

  const updateRow = (key: number, updates: Partial<PaymentRow>) => {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...updates } : row))
    );
    setRowErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    invalidatePreview();
  };

  const selectExcelFile = (file: File | null) => {
    if (file && !file.name.toLowerCase().endsWith(".xlsx")) {
      setSelectedFile(null);
      setImportResult(null);
      setError("Only .xlsx Excel workbooks are supported.");
      return;
    }
    if (file && file.size > MAX_EXCEL_BYTES) {
      setSelectedFile(null);
      setImportResult(null);
      setError("Excel file cannot exceed 5 MB.");
      return;
    }
    setSelectedFile(file);
    setImportResult(null);
    setImportProofFiles({});
    invalidatePreview();
  };

  const addRow = () => {
    if (rows.length >= MAX_PAYMENT_ROWS) return;
    setRows((current) => [...current, createPaymentRow(nextKey)]);
    setNextKey((current) => current + 1);
    invalidatePreview();
  };

  const removeRow = (key: number) => {
    setRows((current) =>
      current.length === 1
        ? [createPaymentRow(nextKey)]
        : current.filter((row) => row.key !== key)
    );
    setNextKey((current) => current + 1);
    setRowErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    invalidatePreview();
  };

  const handleProofChange = (
    file: File | null,
    input: HTMLInputElement,
    update: (file: File | null) => void
  ) => {
    if (!file) {
      update(null);
      invalidatePreview();
      return;
    }
    const validationError = validateUploadImage(file);
    if (validationError) {
      setError(validationError);
      input.value = "";
      update(null);
      invalidatePreview();
      return;
    }
    update(file);
    invalidatePreview();
  };

  const buildManualPayload = (): {
    payments: BulkPaymentInput[];
    proofFiles: Record<string, File>;
  } | null => {
    const errors: Record<number, string> = {};
    const proofFiles: Record<string, File> = {};
    const payments: BulkPaymentInput[] = [];

    rows.forEach((row, index) => {
      const label = rows.length > 1 ? `Row ${index + 1}: ` : "";
      const amount = row.amount.trim();
      if (!row.customer) errors[row.key] = `${label}Choose a customer from the suggestions.`;
      else if (!isValidDate(row.date)) errors[row.key] = `${label}Enter a valid payment date.`;
      else if (!AMOUNT_REGEX.test(amount) || Number(amount) <= 0) {
        errors[row.key] = `${label}Enter a positive amount with up to 2 decimal places.`;
      } else if (row.description.trim().length > 255) {
        errors[row.key] = `${label}Description cannot exceed 255 characters.`;
      } else if (row.mode !== "Cash" && !row.proofFile) {
        errors[row.key] = `${label}A proof image is required for ${row.mode} payments.`;
      }

      if (!row.customer || errors[row.key]) return;

      const proofField = `proof_${index}`;
      const payment: BulkPaymentInput = {
        customerId: row.customer.id,
        payDate: row.date,
        amount,
        mode: row.mode,
      };
      if (row.description.trim()) payment.description = row.description.trim();
      if (row.proofFile) {
        payment.proofField = proofField;
        proofFiles[proofField] = row.proofFile;
      }
      payments.push(payment);
    });

    setRowErrors(errors);
    if (Object.keys(errors).length > 0) {
      setError("Correct the highlighted rows, then preview again.");
      return null;
    }
    return { payments, proofFiles };
  };

  const getImportedPayload = (): {
    payments: BulkPaymentInput[];
    proofFiles: Record<string, File>;
  } | null => {
    if (!importResult?.canPreview || importResult.payments.length === 0) {
      setError("Import a valid Excel file before previewing payments.");
      return null;
    }

    const missingProof = importResult.payments.find(
      (payment) => payment.mode !== "Cash" && !payment.proofField
    );
    if (missingProof) {
      setError(`A proof image is required for ${missingProof.mode} payments.`);
      return null;
    }

    const missingField = importResult.payments.find(
      (payment) => payment.proofField && !importProofFiles[payment.proofField]
    );
    if (missingField) {
      setError(`Add the required proof image for ${missingField.customerName} (${missingField.phone}).`);
      return null;
    }

    return {
      payments: importResult.payments.map((payment) => ({
        customerId: payment.customerId,
        payDate: payment.payDate,
        amount: payment.amount,
        mode: payment.mode,
        ...(payment.description ? { description: payment.description } : {}),
        ...(payment.proofField ? { proofField: payment.proofField } : {}),
      })),
      proofFiles: importProofFiles,
    };
  };

  const handlePreview = async () => {
    setError("");
    setSuccess("");
    setPreview(null);
    const payload = mode === "manual" ? buildManualPayload() : getImportedPayload();
    if (!payload) return;

    setBusy(true);
    try {
      const result = await previewBulkPaymentsRequest(
        payload.payments,
        payload.proofFiles
      );
      setPreview(result);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to preview these payments."));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!preview) return;
    const payload = mode === "manual" ? buildManualPayload() : getImportedPayload();
    if (!payload) {
      setPreview(null);
      return;
    }

    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await confirmBulkPaymentsRequest(
        payload.payments,
        payload.proofFiles
      );
      setSuccess(
        `${result.summary.paymentCount} payment${result.summary.paymentCount === 1 ? "" : "s"} saved successfully. Total: ${formatAmount(result.summary.totalPaymentAmount)}.`
      );
      setPreview(null);
      if (mode === "manual") {
        setRows([createPaymentRow(nextKey)]);
        setNextKey((current) => current + 1);
        setRowErrors({});
      } else {
        setSelectedFile(null);
        setImportResult(null);
        setImportProofFiles({});
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to save these payments."));
      setPreview(null);
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    if (!selectedFile) {
      setError("Choose an .xlsx file to import.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    setImportResult(null);
    setPreview(null);
    try {
      const result = await importBulkPaymentsExcelRequest(selectedFile);
      setImportResult(result);
      if (result.summary.invalidRows > 0) {
        setError("Some spreadsheet rows need correction. Update the workbook and import it again.");
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to import this Excel file."));
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setBusy(true);
    setError("");
    try {
      const blob = await downloadBulkPaymentTemplateRequest();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "closetstock-bulk-payments-template.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to download the Excel template."));
    } finally {
      setBusy(false);
    }
  };

  const changeMode = (nextMode: "manual" | "excel") => {
    setMode(nextMode);
    setPreview(null);
    setError("");
    setSuccess("");
  };

  const totalAmount = rows.reduce((total, row) => {
    const amount = Number(row.amount);
    return total + (Number.isFinite(amount) && amount > 0 ? amount : 0);
  }, 0);

  const handleImportProof = (
    fieldName: string,
    file: File | null,
    input: HTMLInputElement
  ) => {
    handleProofChange(file, input, (validFile) => {
      setImportProofFiles((current) => {
        const next = { ...current };
        if (validFile) next[fieldName] = validFile;
        else delete next[fieldName];
        return next;
      });
    });
  };

  return (
    <div className="bulk-entry-page">
      <header className="bulk-entry-hero">
        <div>
          <h1><Zap size={21} fill="currentColor" />Bulk Entry</h1>
          <p>Enter multiple payments received at once — for end-of-day reconciliation.</p>
        </div>
        <div className="bulk-entry-hero-mode">
          <span>MODE</span>
          <strong>Payments Received</strong>
        </div>
      </header>

      <div className="bulk-entry-kind-tabs" aria-label="Entry type">
        <button type="button" onClick={onShowCredits}>
          <FileSpreadsheet size={15} /> Credit Given
        </button>
        <button type="button" className="active" aria-current="page">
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
          <FileSpreadsheet size={15} /> Excel import
        </button>
      </div>

      {mode === "manual" ? (
        <>
          <div className="bulk-entry-toolbar">
            <span className="bulk-entry-row-count">{rows.length} {rows.length === 1 ? "row" : "rows"}</span>
            <button type="button" className="bulk-entry-button" onClick={addRow} disabled={busy || rows.length >= MAX_PAYMENT_ROWS}>
              <Plus size={15} /> Add Row
            </button>
            <span className="bulk-entry-toolbar-divider" />
            <button type="button" className="bulk-entry-button bulk-entry-button--template" onClick={() => void handleDownloadTemplate()} disabled={busy}>
              <Download size={15} /> Download Template
            </button>
            <button type="button" className="bulk-entry-toolbar-hint" onClick={() => changeMode("excel")}>
              Import Excel
            </button>
            <span className="bulk-entry-customer-note">Choose existing customers by name or phone</span>
          </div>

          <div className="bulk-entry-rows">
            {rows.map((row, index) => (
              <section className="bulk-payment-row" key={row.key}>
                <div className="bulk-payment-row-heading">
                  <span className="bulk-payment-row-number">{index + 1}</span>
                  <span>ROW {index + 1}</span>
                  <button
                    type="button"
                    className="bulk-remove-row"
                    onClick={() => removeRow(row.key)}
                    disabled={busy}
                    aria-label={`Remove row ${index + 1}`}
                  >
                    <X size={14} /> Remove
                  </button>
                </div>
                <div className="bulk-payment-fields">
                  <div className="bulk-payment-field bulk-payment-field--customer">
                    <label>Customer <span>*</span></label>
                    <CustomerPicker
                      row={row}
                      disabled={busy}
                      onChange={(updates) => updateRow(row.key, updates)}
                    />
                  </div>
                  <div className="bulk-payment-field">
                    <label htmlFor={`payment-date-${row.key}`}>Date <span>*</span></label>
                    <input
                      id={`payment-date-${row.key}`}
                      type="date"
                      value={row.date}
                      disabled={busy}
                      onChange={(event) => updateRow(row.key, { date: event.target.value })}
                    />
                  </div>
                  <div className="bulk-payment-field">
                    <label htmlFor={`payment-amount-${row.key}`}>Amount (Rs) <span>*</span></label>
                    <input
                      id={`payment-amount-${row.key}`}
                      inputMode="decimal"
                      value={row.amount}
                      placeholder="0.00"
                      disabled={busy}
                      onChange={(event) => updateRow(row.key, { amount: event.target.value })}
                    />
                  </div>
                  <div className="bulk-payment-field">
                    <label htmlFor={`payment-mode-${row.key}`}>Mode <span>*</span></label>
                    <select
                      id={`payment-mode-${row.key}`}
                      value={row.mode}
                      disabled={busy}
                      onChange={(event) => updateRow(row.key, { mode: event.target.value as PaymentMode })}
                    >
                      {PAYMENT_MODES.map((paymentMode) => (
                        <option key={paymentMode} value={paymentMode}>{paymentMode}</option>
                      ))}
                    </select>
                  </div>
                  <div className="bulk-payment-field bulk-payment-field--description">
                    <label htmlFor={`payment-note-${row.key}`}>Note</label>
                    <input
                      id={`payment-note-${row.key}`}
                      value={row.description}
                      maxLength={255}
                      placeholder="Optional"
                      disabled={busy}
                      onChange={(event) => updateRow(row.key, { description: event.target.value })}
                    />
                  </div>
                  <PaymentProofPicker
                    id={`payment-proof-${row.key}`}
                    file={row.proofFile}
                    required={row.mode !== "Cash"}
                    disabled={busy}
                    onChange={(file, input) =>
                      handleProofChange(file, input, (validFile) =>
                        updateRow(row.key, { proofFile: validFile })
                      )
                    }
                  />
                </div>
                {rowErrors[row.key] && (
                  <p className="bulk-payment-row-error" role="alert">
                    <AlertCircle size={14} /> {rowErrors[row.key]}
                  </p>
                )}
              </section>
            ))}
          </div>

          <div className="bulk-add-another-wrap">
            <button type="button" className="bulk-entry-button" onClick={addRow} disabled={busy || rows.length >= MAX_PAYMENT_ROWS}>
              <Plus size={15} /> Add Another Row
            </button>
          </div>
          <section className="bulk-entry-total">
            <div><span>TOTAL ENTERED</span><strong>{formatRs(totalAmount)}</strong></div>
            <div className="bulk-entry-total-rows"><span>ROWS</span><strong>{rows.length}</strong></div>
          </section>
        </>
      ) : (
        <section className="bulk-excel-panel">
          <div className="bulk-excel-intro">
            <div className="bulk-excel-icon"><FileSpreadsheet size={22} /></div>
            <div>
              <h2>Import payments from Excel</h2>
              <p>Use the template to enter a customer phone, payment date, amount, mode, and optional description.</p>
            </div>
            <button type="button" className="bulk-entry-button" onClick={() => void handleDownloadTemplate()} disabled={busy}>
              <Download size={15} /> Download Template
            </button>
          </div>
          <div
            className={`bulk-excel-dropzone${selectedFile ? " has-file" : ""}`}
            onDragOver={(event: DragEvent<HTMLDivElement>) => event.preventDefault()}
            onDrop={(event: DragEvent<HTMLDivElement>) => {
              event.preventDefault();
              selectExcelFile(event.dataTransfer.files[0] ?? null);
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={busy}
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                selectExcelFile(event.target.files?.[0] ?? null);
                if (
                  event.target.files?.[0] &&
                  (!event.target.files[0].name.toLowerCase().endsWith(".xlsx") ||
                    event.target.files[0].size > MAX_EXCEL_BYTES)
                ) event.target.value = "";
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
                    setImportResult(null);
                    setImportProofFiles({});
                    setPreview(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  aria-label="Remove selected Excel file"
                ><X size={15} /></button>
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
            <p>Import validates customer phones and spreadsheet rows. Non-cash payments need proof images before preview.</p>
            <button
              type="button"
              className="bulk-entry-button bulk-entry-button--primary"
              onClick={() => void handleImport()}
              disabled={busy || !selectedFile}
            >
              <Upload size={15} /> {busy ? "Importing…" : "Import & Validate"}
            </button>
          </div>

          {importResult && (
            <div className={`bulk-excel-preview${importResult.canPreview ? " is-valid" : " is-invalid"}`}>
              <div className="bulk-excel-preview-heading">
                {importResult.canPreview ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                <div>
                  <strong>{importResult.canPreview ? "Import successful" : "Review required"}</strong>
                  <span>
                    {importResult.summary.validRows} valid · {importResult.summary.invalidRows} invalid of {importResult.summary.totalRows} rows
                  </span>
                </div>
              </div>
              {importResult.payments.length > 0 && (
                <div className="bulk-payment-import-list">
                  {importResult.payments.map((payment, index) => (
                    <div className="bulk-payment-import-row" key={`${index}-${payment.customerId}`}>
                      <div>
                        <strong>{payment.customerName}</strong>
                        <span>{payment.phone} · {payment.payDate} · {payment.mode} · {formatAmount(payment.amount)}</span>
                        {payment.description && <small>{payment.description}</small>}
                      </div>
                      {payment.proofField && (
                        <PaymentProofPicker
                          id={`import-${payment.proofField}`}
                          file={importProofFiles[payment.proofField] ?? null}
                          required
                          disabled={busy}
                          onChange={(file, input) => handleImportProof(payment.proofField!, file, input)}
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
              {importResult.errors.length > 0 && (
                <div className="bulk-payment-import-errors" role="alert">
                  {importResult.errors.map((rowError) => (
                    <p key={rowError.rowNumber}>
                      <strong>Row {rowError.rowNumber}:</strong> {rowError.errors.join(" ")}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {error && <div className="bulk-message bulk-message--error" role="alert"><AlertCircle size={17} />{error}</div>}
      {success && <div className="bulk-message bulk-message--success" role="status"><CheckCircle2 size={17} />{success}</div>}

      {preview && (
        <section className="bulk-validation-result bulk-payment-preview">
          <div className="bulk-validation-success">
            <CheckCircle2 size={19} />
            <div>
              <strong>Payment preview ready</strong>
              <span>
                {preview.summary.paymentCount} payments · {formatAmount(preview.summary.totalPaymentAmount)} total · {formatAmount(preview.summary.totalAllocatedAmount)} allocated · {formatAmount(preview.summary.totalUnallocatedAdvance)} advance
              </span>
            </div>
          </div>
          <div className="bulk-balance-table-wrap">
            <table className="bulk-excel-rows-table">
              <thead>
                <tr><th>Customer</th><th>Phone</th><th>Payments</th><th>Current balance</th><th>Payment total</th><th>Projected balance</th></tr>
              </thead>
              <tbody>
                {preview.customers.map((customer) => (
                  <tr key={customer.customerId}>
                    <td>{customer.customerName}</td>
                    <td>{customer.phone}</td>
                    <td>{customer.paymentCount}</td>
                    <td>{formatAmount(customer.currentBalance)}</td>
                    <td>{formatAmount(customer.totalPaymentAmount)}</td>
                    <td>{formatAmount(customer.projectedBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bulk-balance-table-wrap">
            <table className="bulk-excel-rows-table">
              <thead>
                <tr><th>Row</th><th>Customer</th><th>Date</th><th>Mode</th><th>Amount</th><th>Allocated</th><th>Advance</th></tr>
              </thead>
              <tbody>
                {preview.payments.map((payment) => (
                  <tr key={payment.rowIndex}>
                    <td>{payment.rowIndex + 1}</td>
                    <td>{payment.customerName}</td>
                    <td>{payment.payDate}</td>
                    <td>{payment.mode}</td>
                    <td>{formatAmount(payment.amount)}</td>
                    <td>{formatAmount(payment.allocatedAmount)}</td>
                    <td>{formatAmount(payment.unallocatedAdvance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <footer className="bulk-entry-footer">
        {!preview ? (
          <button
            type="button"
            className="bulk-entry-button bulk-entry-button--primary"
            onClick={() => void handlePreview()}
            disabled={busy || (mode === "excel" && !importResult?.canPreview)}
          >
            <Check size={16} /> {busy ? "Checking…" : "Preview Payments"}
          </button>
        ) : (
          <button
            type="button"
            className="bulk-entry-button bulk-entry-button--save"
            onClick={() => void handleConfirm()}
            disabled={busy}
          >
            <CheckCircle2 size={16} /> {busy ? "Saving…" : `Confirm ${preview.summary.paymentCount} Payment${preview.summary.paymentCount === 1 ? "" : "s"}`}
          </button>
        )}
        <button
          type="button"
          className="bulk-text-button"
          disabled={busy}
          onClick={() => {
            setPreview(null);
            setError("");
            setSuccess("");
            if (mode === "manual") {
              setRows([createPaymentRow(nextKey)]);
              setNextKey((current) => current + 1);
              setRowErrors({});
            } else {
              setSelectedFile(null);
              setImportResult(null);
              setImportProofFiles({});
              if (fileInputRef.current) fileInputRef.current.value = "";
            }
          }}
        >
          Cancel
        </button>
      </footer>
    </div>
  );
}
