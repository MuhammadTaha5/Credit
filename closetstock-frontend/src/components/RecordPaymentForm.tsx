import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import { createPaymentsRequest } from "../api/payments";
import type { BalanceType } from "../types/customers";
import {
  PAYMENT_MODES,
  type CreatePaymentsResult,
  type PaymentItemPayload,
  type PaymentMode,
} from "../types/payments";
import { amountToEnglishWords, formatRs } from "../utils/amountInWords";
import { getTodayDateString, validateUploadImage } from "../utils/date";
import "./RecordPaymentForm.css";

const POSITIVE_DECIMAL_REGEX = /^\d{1,10}(\.\d{1,2})?$/;
const MAX_PAYMENT_ROWS = 20;

interface PaymentRowState {
  key: number;
  mode: PaymentMode;
  amount: string;
  description: string;
  proofFile: File | null;
}

interface RecordPaymentFormProps {
  customerId: number;
  onBalanceUpdated: (balance: string, balanceType: BalanceType) => void;
}

function createEmptyRow(key: number): PaymentRowState {
  return {
    key,
    mode: "Cash",
    amount: "",
    description: "",
    proofFile: null,
  };
}

function deriveBalanceType(balanceStr: string): BalanceType {
  const num = Number(balanceStr);
  if (num > 0) return "receivable";
  if (num < 0) return "advance";
  return "settled";
}

export function RecordPaymentForm({
  customerId,
  onBalanceUpdated,
}: RecordPaymentFormProps) {
  const [payDate, setPayDate] = useState(getTodayDateString);
  const [nextKey, setNextKey] = useState(2);
  const [rows, setRows] = useState<PaymentRowState[]>(() => [createEmptyRow(1)]);

  const [error, setError] = useState("");
  const [lastResult, setLastResult] = useState<CreatePaymentsResult | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  const updateRow = (
    key: number,
    patch: Partial<Omit<PaymentRowState, "key">>
  ) => {
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  };

  const handleAddRow = () => {
    if (rows.length >= MAX_PAYMENT_ROWS) return;
    setRows((prev) => [...prev, createEmptyRow(nextKey)]);
    setNextKey((prev) => prev + 1);
  };

  const handleRemoveRow = (key: number) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((row) => row.key !== key));
  };

  const handleProofChange = (
    key: number,
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError("");
    const file = event.target.files?.[0] || null;
    if (!file) {
      updateRow(key, { proofFile: null });
      return;
    }

    const validationError = validateUploadImage(file);
    if (validationError) {
      setError(validationError);
      event.target.value = "";
      updateRow(key, { proofFile: null });
      return;
    }

    updateRow(key, { proofFile: file });
  };

  const totalBatchAmount = rows.reduce((sum, row) => {
    const clean = row.amount.replace(/,/g, "").trim();
    const numeric = Number(clean);
    return Number.isFinite(numeric) && numeric > 0 ? sum + numeric : sum;
  }, 0);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setLastResult(null);

    if (!payDate) {
      setError("Payment date is required.");
      return;
    }

    const paymentPayloads: PaymentItemPayload[] = [];
    const proofFiles: Record<string, File> = {};

    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      const rowLabel = rows.length > 1 ? `Row ${index + 1}: ` : "";
      const cleanAmount = row.amount.replace(/,/g, "").trim();

      if (!POSITIVE_DECIMAL_REGEX.test(cleanAmount) || Number(cleanAmount) <= 0) {
        setError(
          `${rowLabel}Amount must be greater than zero (up to 2 decimal places).`
        );
        return;
      }

      if (row.description.trim().length > 255) {
        setError(`${rowLabel}Note cannot exceed 255 characters.`);
        return;
      }

      if (row.mode !== "Cash" && !row.proofFile) {
        setError(
          `${rowLabel}A proof image is required for ${row.mode} payments.`
        );
        return;
      }

      const item: PaymentItemPayload = {
        amount: cleanAmount,
        mode: row.mode,
        description: row.description.trim(),
      };

      if (row.proofFile) {
        const proofField = `proof_${index}`;
        item.proofField = proofField;
        proofFiles[proofField] = row.proofFile;
      }

      paymentPayloads.push(item);
    }

    setSubmitting(true);

    try {
      const { result } = await createPaymentsRequest(
        customerId,
        {
          payDate,
          payments: paymentPayloads,
        },
        proofFiles
      );

      onBalanceUpdated(
        result.summary.customerBalance,
        deriveBalanceType(result.summary.customerBalance)
      );

      setLastResult(result);
      setRows([createEmptyRow(nextKey)]);
      setNextKey((prev) => prev + 1);
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to record payments."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="payment-form-card">
      <div className="payment-form-header">
        <h2>Record Payment</h2>
        <p>Add multiple rows for mixed payments.</p>
      </div>

      <form onSubmit={handleSubmit} className="payment-form" noValidate>
        <div className="ledger-field">
          <label htmlFor="payment-pay-date">
            Payment Date <span className="required-star">*</span>
          </label>
          <div className="ledger-input-wrap">
            <input
              id="payment-pay-date"
              type="date"
              value={payDate}
              onChange={(event) => setPayDate(event.target.value)}
              disabled={submitting}
            />
          </div>
        </div>

        <div className="payment-rows-list">
          {rows.map((row, index) => {
            const rowWords = amountToEnglishWords(row.amount);
            const isProofRequired = row.mode !== "Cash";

            return (
              <div
                key={row.key}
                className={`payment-row-block ${
                  rows.length > 1 ? "payment-row-block--bordered" : ""
                }`}
              >
                {rows.length > 1 && (
                  <div className="payment-row-top">
                    <span className="payment-row-badge">
                      Payment #{index + 1}
                    </span>
                    <button
                      type="button"
                      className="payment-row-remove"
                      onClick={() => handleRemoveRow(row.key)}
                      disabled={submitting}
                    >
                      <Trash2 size={13} />
                      <span>Remove</span>
                    </button>
                  </div>
                )}

                <div className="payment-row-grid">
                  <div className="ledger-field">
                    <label htmlFor={`payment-mode-${row.key}`}>
                      Mode <span className="required-star">*</span>
                    </label>
                    <select
                      id={`payment-mode-${row.key}`}
                      className="payment-select"
                      value={row.mode}
                      onChange={(event) => {
                        const nextMode = event.target.value as PaymentMode;
                        updateRow(row.key, {
                          mode: nextMode,
                          ...(nextMode === "Cash" ? { proofFile: null } : {}),
                        });
                      }}
                      disabled={submitting}
                    >
                      {PAYMENT_MODES.map((mode) => (
                        <option key={mode} value={mode}>
                          {mode}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="ledger-field">
                    <label htmlFor={`payment-amount-${row.key}`}>
                      Amount (Rs) <span className="required-star">*</span>
                    </label>
                    <div className="ledger-input-wrap">
                      <input
                        id={`payment-amount-${row.key}`}
                        type="text"
                        inputMode="decimal"
                        value={row.amount}
                        onChange={(event) =>
                          updateRow(row.key, { amount: event.target.value })
                        }
                        placeholder="0.00"
                        disabled={submitting}
                      />
                    </div>
                    {rowWords && (
                      <span className="ledger-field-words">{rowWords}</span>
                    )}
                  </div>
                </div>

                <div className="ledger-field">
                  <label htmlFor={`payment-note-${row.key}`}>Note</label>
                  <div className="ledger-input-wrap">
                    <input
                      id={`payment-note-${row.key}`}
                      type="text"
                      value={row.description}
                      onChange={(event) =>
                        updateRow(row.key, { description: event.target.value })
                      }
                      placeholder="optional"
                      disabled={submitting}
                    />
                  </div>
                </div>

                {isProofRequired && (
                  <div className="ledger-field">
                    <label htmlFor={`payment-proof-${row.key}`}>
                      Proof Image (JPG/PNG/WEBP, max 5MB){" "}
                      <span className="required-star">*</span>
                    </label>
                    <div className="ledger-file-wrap">
                      <input
                        id={`payment-proof-${row.key}`}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => handleProofChange(row.key, event)}
                        disabled={submitting}
                      />
                      {row.proofFile && (
                        <button
                          type="button"
                          className="ledger-file-clear"
                          onClick={() => updateRow(row.key, { proofFile: null })}
                          aria-label="Remove proof image"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {rows.length > 1 && totalBatchAmount > 0 && (
          <div className="payment-batch-total">
            <span>Batch Total ({rows.length} payments)</span>
            <strong>{formatRs(totalBatchAmount)}</strong>
          </div>
        )}

        {lastResult && (
          <div className="success-message payment-allocation-summary" role="status">
            <strong>
              {lastResult.summary.paymentCount}{" "}
              {lastResult.summary.paymentCount === 1 ? "payment" : "payments"}{" "}
              saved ({formatRs(lastResult.summary.totalPaymentAmount)}).
            </strong>
            <span>
              Allocated to bills: {formatRs(lastResult.summary.totalAllocatedAmount)}
              {Number(lastResult.summary.totalUnallocatedAdvance) > 0
                ? ` · Unallocated advance: ${formatRs(
                    lastResult.summary.totalUnallocatedAdvance
                  )}`
                : ""}
            </span>
            {lastResult.payments.some((p) => p.allocations.length > 0) && (
              <ul className="payment-allocation-list">
                {lastResult.payments.flatMap((payment) =>
                  payment.allocations.map((alloc) => (
                    <li key={`${payment.id}-${alloc.creditEntryId}`}>
                      Bill #{alloc.billNo}: {formatRs(alloc.allocatedAmount)}
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
        )}

        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}

        <div className="payment-actions">
          <button
            type="button"
            className="add-payment-row-btn"
            onClick={handleAddRow}
            disabled={submitting || rows.length >= MAX_PAYMENT_ROWS}
          >
            <Plus size={15} />
            <span>Add Another Payment</span>
          </button>

          <button
            type="submit"
            className="save-payment-btn"
            disabled={submitting}
          >
            {submitting ? "Saving..." : "Save Payment(s)"}
          </button>
        </div>
      </form>
    </section>
  );
}
