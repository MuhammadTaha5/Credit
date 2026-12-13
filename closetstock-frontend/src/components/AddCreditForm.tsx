import { useRef, useState } from "react";
import { X } from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import { createCreditRequest } from "../api/credits";
import type { BalanceType } from "../types/customers";
import { amountToEnglishWords, formatRs } from "../utils/amountInWords";
import {
  addDaysToDateString,
  getTodayDateString,
  validateUploadImage,
} from "../utils/date";
import "./AddCreditForm.css";

const POSITIVE_DECIMAL_REGEX = /^\d{1,10}(\.\d{1,2})?$/;

interface AddCreditFormProps {
  customerId: number;
  defaultDueDays: number | null;
  onBalanceUpdated: (balance: string, balanceType: BalanceType) => void;
}

export function AddCreditForm({
  customerId,
  defaultDueDays,
  onBalanceUpdated,
}: AddCreditFormProps) {
  const effectiveDueDays = defaultDueDays ?? 30;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [entryDate, setEntryDate] = useState(getTodayDateString);
  const [billNo, setBillNo] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(() =>
    addDaysToDateString(getTodayDateString(), effectiveDueDays)
  );
  const [dueDateTouched, setDueDateTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [billImage, setBillImage] = useState<File | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const amountWords = amountToEnglishWords(amount);

  const handleEntryDateChange = (nextDate: string) => {
    setEntryDate(nextDate);
    if (!dueDateTouched && nextDate) {
      setDueDate(addDaysToDateString(nextDate, effectiveDueDays));
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setError("");
    const file = event.target.files?.[0] || null;
    if (!file) {
      setBillImage(null);
      return;
    }

    const validationError = validateUploadImage(file);
    if (validationError) {
      setError(validationError);
      event.target.value = "";
      setBillImage(null);
      return;
    }

    setBillImage(file);
  };

  const clearSelectedFile = () => {
    setBillImage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    const trimmedBillNo = billNo.trim();
    const trimmedInvoiceNo = invoiceNo.trim();
    const trimmedDescription = description.trim();
    const cleanAmount = amount.replace(/,/g, "").trim();

    if (!entryDate) {
      setError("Entry date is required.");
      return;
    }

    if (!trimmedBillNo || trimmedBillNo.length > 50) {
      setError("Bill No is required (max 50 characters).");
      return;
    }

    if (trimmedInvoiceNo.length > 50) {
      setError("Invoice No cannot exceed 50 characters.");
      return;
    }

    if (!POSITIVE_DECIMAL_REGEX.test(cleanAmount) || Number(cleanAmount) <= 0) {
      setError("Credit amount must be greater than zero (up to 2 decimals).");
      return;
    }

    if (dueDate && dueDate < entryDate) {
      setError("Due date cannot be before entry date.");
      return;
    }

    if (trimmedDescription.length > 255) {
      setError("Description cannot exceed 255 characters.");
      return;
    }

    setSubmitting(true);

    try {
      const result = await createCreditRequest(
        customerId,
        {
          entryDate,
          billNo: trimmedBillNo,
          invoiceNo: trimmedInvoiceNo || null,
          amount: cleanAmount,
          dueDate: dueDate || undefined,
          description: trimmedDescription || null,
        },
        billImage
      );

      onBalanceUpdated(result.credit.customerBalance, result.credit.balanceType);

      setBillNo("");
      setInvoiceNo("");
      setAmount("");
      setDescription("");
      setDueDateTouched(false);
      setDueDate(addDaysToDateString(entryDate, effectiveDueDays));
      clearSelectedFile();

      setSuccess(
        `Credit Bill #${result.credit.billNo} (${formatRs(result.credit.amount)}) added.`
      );
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to create credit entry."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="credit-form-card">
      <h2>Add Credit Entry (Bill)</h2>

      <form onSubmit={handleSubmit} className="credit-form" noValidate>
        <div className="credit-form-grid-2">
          <div className="ledger-field">
            <label htmlFor="credit-entry-date">
              Date <span className="required-star">*</span>
            </label>
            <div className="ledger-input-wrap">
              <input
                id="credit-entry-date"
                type="date"
                value={entryDate}
                onChange={(event) => handleEntryDateChange(event.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="ledger-field">
            <label htmlFor="credit-bill-no">
              Bill No <span className="required-star">*</span>
            </label>
            <div className="ledger-input-wrap">
              <input
                id="credit-bill-no"
                type="text"
                value={billNo}
                onChange={(event) => setBillNo(event.target.value)}
                placeholder="e.g. 1023"
                disabled={submitting}
              />
            </div>
          </div>
        </div>

        <div className="credit-form-grid-2">
          <div className="ledger-field">
            <label htmlFor="credit-invoice-no">Invoice No</label>
            <div className="ledger-input-wrap">
              <input
                id="credit-invoice-no"
                type="text"
                value={invoiceNo}
                onChange={(event) => setInvoiceNo(event.target.value)}
                placeholder="e.g. INV-1023"
                disabled={submitting}
              />
            </div>
          </div>

          <div className="ledger-field">
            <label htmlFor="credit-amount">
              Credit Amount (Rs) <span className="required-star">*</span>
            </label>
            <div className="ledger-input-wrap">
              <input
                id="credit-amount"
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
                disabled={submitting}
              />
            </div>
            {amountWords && (
              <span className="ledger-field-words">{amountWords}</span>
            )}
          </div>
        </div>

        <div className="ledger-field">
          <label htmlFor="credit-due-date">Due Date</label>
          <div className="ledger-input-wrap">
            <input
              id="credit-due-date"
              type="date"
              value={dueDate}
              onChange={(event) => {
                setDueDate(event.target.value);
                setDueDateTouched(true);
              }}
              disabled={submitting}
            />
          </div>
          <span className="ledger-field-hint">
            Default: {effectiveDueDays} days from entry date
          </span>
        </div>

        <div className="ledger-field">
          <label htmlFor="credit-description">Description</label>
          <div className="ledger-input-wrap">
            <input
              id="credit-description"
              type="text"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="e.g. 12 shirts..."
              disabled={submitting}
            />
          </div>
        </div>

        <div className="ledger-field">
          <label htmlFor="credit-bill-image">
            Bill Image (JPG/PNG/WEBP, max 5MB)
          </label>
          <div className="ledger-file-wrap">
            <input
              ref={fileInputRef}
              id="credit-bill-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              disabled={submitting}
            />
            {billImage && (
              <button
                type="button"
                className="ledger-file-clear"
                onClick={clearSelectedFile}
                aria-label="Remove selected bill image"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        {success && (
          <div className="success-message" role="status">
            {success}
          </div>
        )}

        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}

        <button
          type="submit"
          className="credit-submit-btn"
          disabled={submitting}
        >
          {submitting ? "Adding Credit..." : "Add Credit"}
        </button>
      </form>
    </section>
  );
}
