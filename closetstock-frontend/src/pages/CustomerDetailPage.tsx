import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Pencil,
  Printer,
  X,
} from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import {
  createCustomerDiscountRequest,
  getCustomerByIdRequest,
  updateCustomerOpeningBalanceRequest,
} from "../api/customers";
import { getCustomerLedgerRequest } from "../api/ledger";
import { AddCreditForm } from "../components/AddCreditForm";
import { CustomerBalanceText } from "../components/CustomerBalanceText";
import { CustomerLedger } from "../components/CustomerLedger";
import { RecordPaymentForm } from "../components/RecordPaymentForm";
import { useAuth } from "../context/auth-context";
import type {
  BalanceType,
  CreateCustomerDiscountPayload,
  CustomerDetail,
  UpdateCustomerOpeningBalancePayload,
} from "../types/customers";
import type { CustomerLedgerData, LedgerFilterState } from "../types/ledger";
import { formatRs } from "../utils/amountInWords";
import {
  exportCustomerLedgerCsv,
  exportCustomerLedgerExcel,
  printCustomerLedger,
} from "../utils/ledgerExport";
import "./CustomerDetailPage.css";

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 10);
}

function isValidOpeningDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function getLocalDate(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

function amountToCents(value: string): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

function centsToAmount(value: bigint): string {
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
}

function buildWhatsAppUrl(phone: string, name: string, balance: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;

  const waNumber =
    digits.startsWith("0") && digits.length >= 10
      ? `92${digits.slice(1)}`
      : digits;

  const message =
    `Assalam-o-Alaikum ${name},\n\n` +
    `Aap ka Khadija's par baqaya balance ${formatRs(balance)} hai.\n\n` +
    `Shukriya,\nKhadija's`;

  return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
}

function formatSignedRs(value: number): string {
  if (value < 0) {
    return `Rs -${Math.abs(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return formatRs(value);
}

async function getLedgerForPrint(
  customerId: number,
  filters?: LedgerFilterState
): Promise<CustomerLedgerData> {
  const requestFilters = {
    ...(filters
      ? {
          from: filters.from || undefined,
          to: filters.to || undefined,
          type: filters.type,
        }
      : { type: "all" as const }),
    limit: 100,
  };
  const firstPage = await getCustomerLedgerRequest(customerId, {
    ...requestFilters,
    page: 1,
  });
  const transactions = [...firstPage.transactions];

  for (let page = 2; page <= firstPage.pagination.totalPages; page += 1) {
    const result = await getCustomerLedgerRequest(customerId, {
      ...requestFilters,
      page,
    });
    transactions.push(...result.transactions);
  }

  return { ...firstPage, transactions };
}

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const numericId = Number(id);
  const isValidId = Boolean(id) && Number.isInteger(numericId) && numericId > 0;

  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [loading, setLoading] = useState(isValidId);
  const [ledgerRefreshTick, setLedgerRefreshTick] = useState(0);
  const [openingBalanceEditorOpen, setOpeningBalanceEditorOpen] = useState(false);
  const [openingBalanceDraft, setOpeningBalanceDraft] = useState("");
  const [openingDateDraft, setOpeningDateDraft] = useState("");
  const [openingBalanceReason, setOpeningBalanceReason] = useState("");
  const [openingBalanceSaving, setOpeningBalanceSaving] = useState(false);
  const [openingBalanceError, setOpeningBalanceError] = useState("");
  const [openingBalanceFieldErrors, setOpeningBalanceFieldErrors] = useState<{
    openingBalance?: string;
    openingDate?: string;
    reason?: string;
  }>({});
  const [discountModalOpen, setDiscountModalOpen] = useState(false);
  const [discountAmountDraft, setDiscountAmountDraft] = useState("");
  const [discountDateDraft, setDiscountDateDraft] = useState("");
  const [discountReasonDraft, setDiscountReasonDraft] = useState("");
  const [discountSaving, setDiscountSaving] = useState(false);
  const [discountError, setDiscountError] = useState("");
  const [discountFieldErrors, setDiscountFieldErrors] = useState<{
    amount?: string;
    adjustmentDate?: string;
    reason?: string;
  }>({});
  const [ledgerFilters, setLedgerFilters] = useState<LedgerFilterState>({
    from: "",
    to: "",
    type: "all",
  });
  const [exporting, setExporting] = useState<
    "csv" | "xls" | "print" | "print-filtered" | null
  >(null);
  const [error, setError] = useState(
    isValidId ? "" : "Invalid customer ID."
  );

  useEffect(() => {
    if (!isValidId) return;

    let active = true;

    const fetchCustomer = async () => {
      try {
        const result = await getCustomerByIdRequest(numericId);
        if (active) {
          setCustomer(result);
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(getApiErrorMessage(err, "Unable to load customer details."));
          setCustomer(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchCustomer();

    return () => {
      active = false;
    };
  }, [numericId, isValidId]);

  useEffect(() => {
    if (!openingBalanceEditorOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !openingBalanceSaving) {
        setOpeningBalanceEditorOpen(false);
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [openingBalanceEditorOpen, openingBalanceSaving]);

  useEffect(() => {
    if (!discountModalOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !discountSaving) {
        setDiscountModalOpen(false);
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [discountModalOpen, discountSaving]);

  const handleBalanceUpdated = (
    balance: string,
    balanceType: BalanceType
  ) => {
    setCustomer((prev) =>
      prev ? { ...prev, balance, balanceType } : prev
    );
    setLedgerRefreshTick((prev) => prev + 1);
  };

  const openOpeningBalanceEditor = () => {
    if (!customer) return;
    setOpeningBalanceDraft(customer.openingBalance);
    setOpeningDateDraft(customer.openingDate?.slice(0, 10) ?? "");
    setOpeningBalanceReason("");
    setOpeningBalanceError("");
    setOpeningBalanceFieldErrors({});
    setOpeningBalanceEditorOpen(true);
  };

  const closeOpeningBalanceEditor = () => {
    if (openingBalanceSaving) return;
    setOpeningBalanceEditorOpen(false);
  };

  const handleOpeningBalanceSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!customer) return;

    const openingBalance = openingBalanceDraft.trim();
    const reason = openingBalanceReason.trim();
    const fieldErrors: typeof openingBalanceFieldErrors = {};

    if (!/^-?\d+(\.\d{1,2})?$/.test(openingBalance)) {
      fieldErrors.openingBalance = "Enter a valid amount with up to 2 decimal places.";
    } else if (Math.abs(Number(openingBalance)) > 9999999999.99) {
      fieldErrors.openingBalance = "Opening balance exceeds the allowed amount.";
    }

    if (openingDateDraft && !isValidOpeningDate(openingDateDraft)) {
      fieldErrors.openingDate = "Enter a valid opening date.";
    }

    if (reason.length < 3 || reason.length > 500) {
      fieldErrors.reason = "Reason must be between 3 and 500 characters.";
    }

    setOpeningBalanceFieldErrors(fieldErrors);
    setOpeningBalanceError("");
    if (Object.keys(fieldErrors).length > 0) return;

    const payload: UpdateCustomerOpeningBalancePayload = {
      openingBalance,
      openingDate: openingDateDraft || null,
      reason,
    };

    setOpeningBalanceSaving(true);
    try {
      const result = await updateCustomerOpeningBalanceRequest(
        customer.id,
        payload
      );
      setCustomer((current) =>
        current
          ? {
              ...current,
              openingBalance: result.customer.openingBalance,
              openingDate: result.customer.openingDate,
              balance: result.customer.balance,
              balanceType: result.customer.balanceType,
            }
          : current
      );
      setLedgerRefreshTick((current) => current + 1);
      setOpeningBalanceEditorOpen(false);
    } catch (requestError: unknown) {
      setOpeningBalanceError(
        getApiErrorMessage(
          requestError,
          "Unable to update customer opening balance."
        )
      );
    } finally {
      setOpeningBalanceSaving(false);
    }
  };

  const openDiscountModal = () => {
    if (!customer || Number(customer.balance) <= 0) return;
    setDiscountAmountDraft("");
    setDiscountDateDraft(getLocalDate());
    setDiscountReasonDraft("");
    setDiscountError("");
    setDiscountFieldErrors({});
    setDiscountModalOpen(true);
  };

  const closeDiscountModal = () => {
    if (discountSaving) return;
    setDiscountModalOpen(false);
  };

  const handleDiscountSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!customer) return;

    const amount = discountAmountDraft.trim();
    const adjustmentDate = discountDateDraft;
    const reason = discountReasonDraft.trim();
    const fieldErrors: typeof discountFieldErrors = {};
    const currentBalance = Number(customer.balance);

    if (!Number.isFinite(currentBalance) || currentBalance <= 0) {
      setDiscountFieldErrors({});
      setDiscountError("This customer has no outstanding balance to discount.");
      return;
    }

    if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount) || amountToCents(amount) <= 0n) {
      fieldErrors.amount = "Enter a positive amount with up to 2 decimal places.";
    } else if (
      amountToCents(amount) > amountToCents(customer.balance)
    ) {
      fieldErrors.amount = "Discount cannot exceed the outstanding balance.";
    }

    if (!isValidOpeningDate(adjustmentDate)) {
      fieldErrors.adjustmentDate = "Enter a valid adjustment date.";
    }

    if (reason.length < 3 || reason.length > 500) {
      fieldErrors.reason = "Reason must be between 3 and 500 characters.";
    }

    setDiscountFieldErrors(fieldErrors);
    setDiscountError("");

    if (Object.keys(fieldErrors).length > 0) return;

    const payload: CreateCustomerDiscountPayload = {
      amount,
      adjustmentDate,
      reason,
    };

    setDiscountSaving(true);
    try {
      const { result } = await createCustomerDiscountRequest(
        customer.id,
        payload
      );
      setCustomer((current) =>
        current
          ? {
              ...current,
              balance: result.customer.balance,
              balanceType: result.customer.balanceType,
            }
          : current
      );
      setDiscountModalOpen(false);
    } catch (requestError: unknown) {
      setDiscountError(
        getApiErrorMessage(
          requestError,
          "Unable to apply the customer discount."
        )
      );
    } finally {
      setDiscountSaving(false);
    }
  };

  const handleExport = async (
    format: "csv" | "xls" | "print" | "print-filtered"
  ) => {
    if (!customer || exporting) return;
    setExporting(format);

    try {
      const ledger = format === "print"
        ? await getLedgerForPrint(customer.id)
        : format === "print-filtered"
          ? await getLedgerForPrint(customer.id, ledgerFilters)
          : await getCustomerLedgerRequest(customer.id, {
            page: 1,
            limit: 100,
          });

      const preparedBy = user?.full_name || user?.username || "Staff";

      if (format === "xls") {
        exportCustomerLedgerExcel({ customer, ledger, preparedBy });
      } else if (format === "csv") {
        exportCustomerLedgerCsv({ customer, ledger, preparedBy });
      } else {
        printCustomerLedger({
          customer,
          ledger,
          preparedBy,
          filters: format === "print-filtered" ? ledgerFilters : undefined,
        });
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to export customer ledger."));
    } finally {
      setExporting(null);
    }
  };

  if (loading) {
    return (
      <div className="customer-detail-page">
        <div className="customer-detail-card users-feedback" role="status">
          <div className="auth-loading-spinner" />
          <span>Loading customer details...</span>
        </div>
      </div>
    );
  }

  if (error || !customer) {
    return (
      <div className="customer-detail-page">
        <div
          className="customer-detail-card users-feedback users-feedback--error"
          role="alert"
        >
          <span>{error || "Customer not found."}</span>
        </div>
        <Link to="/customers" className="back-to-users-link">
          <ArrowLeft size={15} />
          <span>Back to customers</span>
        </Link>
      </div>
    );
  }

  const waUrl = buildWhatsAppUrl(
    customer.phone,
    customer.name,
    customer.balance
  );

  const creditLimitNum =
    customer.creditLimit !== null ? Number(customer.creditLimit) : null;
  const balanceNum = Number(customer.balance);
  const availableCredit =
    creditLimitNum !== null ? creditLimitNum - balanceNum : null;
  const usedRatio =
    creditLimitNum !== null && creditLimitNum > 0
      ? Math.min(100, Math.max(0, (balanceNum / creditLimitNum) * 100))
      : 0;
  const fillVariant =
    creditLimitNum !== null && balanceNum > creditLimitNum
      ? "over"
      : usedRatio >= 80
        ? "warn"
        : "ok";
  const fillWidth = balanceNum <= 0 ? 100 : usedRatio;
  const isSuperadmin = user?.role === "superadmin";
  const discountAmountCents =
    /^\d{1,10}(\.\d{1,2})?$/.test(discountAmountDraft)
      ? amountToCents(discountAmountDraft)
      : null;
  const customerBalanceCents =
    Number.isFinite(balanceNum) && balanceNum > 0
      ? amountToCents(customer.balance)
      : 0n;
  const discountPreviewCents =
    discountAmountCents !== null &&
    discountAmountCents > 0n &&
    discountAmountCents <= customerBalanceCents
      ? customerBalanceCents - discountAmountCents
      : null;

  return (
    <div className="customer-detail-page">
      <header className="customer-detail-header">
        <div>
          <h1>{customer.name}</h1>
          <span className="customer-detail-phone">
            {customer.phone}
            {customer.address ? ` · ${customer.address}` : ""}
          </span>
        </div>

        <div className="customer-detail-right">
          <div className="customer-detail-balance-box">
            <span className="customer-detail-balance-label">
              CURRENT BALANCE
            </span>
            <CustomerBalanceText
              balance={customer.balance}
              balanceType={customer.balanceType}
            />
          </div>

          {creditLimitNum !== null && creditLimitNum > 0 && availableCredit !== null && (
            <div className="credit-limit-box">
              <span className="credit-limit-label">CREDIT LIMIT</span>
              <span className="credit-limit-values">
                {formatSignedRs(balanceNum)} / {formatRs(creditLimitNum)}
              </span>
              <div className="credit-limit-track">
                <div
                  className={`credit-limit-fill credit-limit-fill--${fillVariant}`}
                  style={{ width: `${fillWidth}%` }}
                />
              </div>
              <span className="credit-limit-avail">
                {availableCredit >= 0
                  ? `Available: ${formatRs(availableCredit)}`
                  : `Over limit by: ${formatRs(Math.abs(availableCredit))}`}
              </span>
            </div>
          )}

          <div className="customer-detail-tools">
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                className="detail-tool-btn detail-tool-btn--whatsapp"
              >
                <MessageCircle size={13} />
                <span>WhatsApp</span>
              </a>
            )}

            <button
              type="button"
              className="detail-tool-btn detail-tool-btn--excel"
              onClick={() => void handleExport("xls")}
              disabled={exporting !== null}
            >
              <FileSpreadsheet size={13} />
              <span>{exporting === "xls" ? "Exporting..." : "Excel"}</span>
            </button>

            <button
              type="button"
              className="detail-tool-btn detail-tool-btn--csv"
              onClick={() => void handleExport("csv")}
              disabled={exporting !== null}
            >
              <Download size={13} />
              <span>{exporting === "csv" ? "Exporting..." : "CSV"}</span>
            </button>

            <button
              type="button"
              className="detail-tool-btn detail-tool-btn--print"
              onClick={() => void handleExport("print")}
              disabled={exporting !== null}
            >
              <Printer size={13} />
              <span>{exporting === "print" ? "Preparing..." : "Print"}</span>
            </button>

            {isSuperadmin && (
              <button
                type="button"
                className="detail-tool-btn detail-tool-btn--discount"
                onClick={openDiscountModal}
                disabled={!Number.isFinite(balanceNum) || balanceNum <= 0}
              >
                <span>Give Discount</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="customer-ledger-forms-grid">
        <AddCreditForm
          customerId={customer.id}
          defaultDueDays={customer.defaultDueDays}
          onBalanceUpdated={handleBalanceUpdated}
        />

        <RecordPaymentForm
          customerId={customer.id}
          onBalanceUpdated={handleBalanceUpdated}
        />
      </div>

      <CustomerLedger
        customerId={customer.id}
        refreshSignal={ledgerRefreshTick}
        onFiltersChange={setLedgerFilters}
        onPrintFiltered={() => void handleExport("print-filtered")}
        isExporting={exporting !== null}
        isPrintingFiltered={exporting === "print-filtered"}
      />

      <section className="customer-detail-card">
        <div className="customer-detail-card-heading">
          <h2>Customer Profile</h2>
          {isSuperadmin && (
            <button
              type="button"
              className="customer-opening-balance-edit-btn"
              onClick={openOpeningBalanceEditor}
            >
              <Pencil size={14} />
              Edit opening balance
            </button>
          )}
        </div>

        <div className="customer-detail-grid">
          <div className="customer-detail-item">
            <span className="customer-detail-item-label">Address</span>
            <span className="customer-detail-item-value">
              {customer.address || "—"}
            </span>
          </div>

          <div className="customer-detail-item">
            <span className="customer-detail-item-label">Opening Balance</span>
            <span className="customer-detail-item-value">
              {formatRs(customer.openingBalance)}
              {Number(customer.openingBalance) < 0 ? " (Advance)" : ""}
            </span>
          </div>

          <div className="customer-detail-item">
            <span className="customer-detail-item-label">Opening Date</span>
            <span className="customer-detail-item-value">
              {formatDate(customer.openingDate)}
            </span>
          </div>

          <div className="customer-detail-item">
            <span className="customer-detail-item-label">Credit Limit</span>
            <span className="customer-detail-item-value">
              {customer.creditLimit === null
                ? "No limit"
                : formatRs(customer.creditLimit)}
            </span>
          </div>

          <div className="customer-detail-item">
            <span className="customer-detail-item-label">Default Due Days</span>
            <span className="customer-detail-item-value">
              {customer.defaultDueDays === null
                ? "—"
                : `${customer.defaultDueDays} days`}
            </span>
          </div>
        </div>
      </section>

      {discountModalOpen && (
        <div
          className="opening-balance-modal-backdrop"
          role="presentation"
          onClick={closeDiscountModal}
        >
          <section
            className="opening-balance-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="discount-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="opening-balance-modal-heading">
              <div>
                <h2 id="discount-modal-title">Give customer discount</h2>
                <p>
                  Apply a discount to {customer.name}'s outstanding balance.
                  This is not a payment.
                </p>
              </div>
              <button
                type="button"
                className="opening-balance-modal-close"
                onClick={closeDiscountModal}
                disabled={discountSaving}
                aria-label="Close discount form"
              >
                <X size={18} />
              </button>
            </div>

            <div className="customer-detail-item">
              <span className="customer-detail-item-label">
                Current outstanding balance
              </span>
              <span className="customer-detail-item-value">
                {formatRs(customer.balance)}
              </span>
            </div>

            <form
              className="opening-balance-form"
              onSubmit={(event) => void handleDiscountSubmit(event)}
              noValidate
            >
              <div className="opening-balance-form-grid">
                <label
                  className="opening-balance-field"
                  htmlFor="discount-amount-input"
                >
                  Discount amount
                  <input
                    id="discount-amount-input"
                    type="text"
                    inputMode="decimal"
                    value={discountAmountDraft}
                    onChange={(event) => {
                      setDiscountAmountDraft(event.target.value);
                      setDiscountFieldErrors((current) => ({
                        ...current,
                        amount: undefined,
                      }));
                      setDiscountError("");
                    }}
                    aria-invalid={Boolean(discountFieldErrors.amount)}
                    aria-describedby={
                      discountFieldErrors.amount
                        ? "discount-amount-error"
                        : undefined
                    }
                    autoFocus
                  />
                  {discountFieldErrors.amount && (
                    <span
                      id="discount-amount-error"
                      className="opening-balance-field-error"
                      role="alert"
                    >
                      {discountFieldErrors.amount}
                    </span>
                  )}
                </label>

                <label
                  className="opening-balance-field"
                  htmlFor="discount-date-input"
                >
                  Adjustment date
                  <input
                    id="discount-date-input"
                    type="date"
                    value={discountDateDraft}
                    onChange={(event) => {
                      setDiscountDateDraft(event.target.value);
                      setDiscountFieldErrors((current) => ({
                        ...current,
                        adjustmentDate: undefined,
                      }));
                      setDiscountError("");
                    }}
                    aria-invalid={Boolean(discountFieldErrors.adjustmentDate)}
                    aria-describedby={
                      discountFieldErrors.adjustmentDate
                        ? "discount-date-error"
                        : undefined
                    }
                  />
                  {discountFieldErrors.adjustmentDate && (
                    <span
                      id="discount-date-error"
                      className="opening-balance-field-error"
                      role="alert"
                    >
                      {discountFieldErrors.adjustmentDate}
                    </span>
                  )}
                </label>

                <label
                  className="opening-balance-field opening-balance-field--full"
                  htmlFor="discount-reason-input"
                >
                  Reason
                  <textarea
                    id="discount-reason-input"
                    rows={3}
                    maxLength={500}
                    value={discountReasonDraft}
                    onChange={(event) => {
                      setDiscountReasonDraft(event.target.value);
                      setDiscountFieldErrors((current) => ({
                        ...current,
                        reason: undefined,
                      }));
                      setDiscountError("");
                    }}
                    aria-invalid={Boolean(discountFieldErrors.reason)}
                    aria-describedby={
                      discountFieldErrors.reason
                        ? "discount-reason-error"
                        : undefined
                    }
                  />
                  {discountFieldErrors.reason && (
                    <span
                      id="discount-reason-error"
                      className="opening-balance-field-error"
                      role="alert"
                    >
                      {discountFieldErrors.reason}
                    </span>
                  )}
                  <span>{discountReasonDraft.length}/500</span>
                </label>
              </div>

              {discountPreviewCents !== null && (
                <p className="discount-balance-preview">
                  Remaining balance:{" "}
                  {formatRs(centsToAmount(discountPreviewCents))}
                </p>
              )}

              {discountError && (
                <p className="opening-balance-form-error" role="alert">
                  {discountError}
                </p>
              )}

              <div className="opening-balance-form-actions">
                <button
                  type="button"
                  className="opening-balance-cancel-btn"
                  onClick={closeDiscountModal}
                  disabled={discountSaving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="opening-balance-save-btn"
                  disabled={
                    discountSaving ||
                    !Number.isFinite(balanceNum) ||
                    balanceNum <= 0
                  }
                >
                  {discountSaving ? "Applying..." : "Apply discount"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {openingBalanceEditorOpen && (
        <div
          className="opening-balance-modal-backdrop"
          role="presentation"
          onClick={closeOpeningBalanceEditor}
        >
          <section
            className="opening-balance-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="opening-balance-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="opening-balance-modal-heading">
              <div>
                <h2 id="opening-balance-modal-title">Edit opening balance</h2>
                <p>Use a negative amount for a customer advance. Changes are recorded in the audit history.</p>
              </div>
              <button
                type="button"
                className="opening-balance-modal-close"
                onClick={closeOpeningBalanceEditor}
                disabled={openingBalanceSaving}
                aria-label="Close edit opening balance"
              >
                <X size={18} />
              </button>
            </div>

            <form
              className="opening-balance-form"
              onSubmit={(event) => void handleOpeningBalanceSubmit(event)}
              noValidate
            >
              <div className="opening-balance-form-grid">
                <label className="opening-balance-field" htmlFor="opening-balance-input">
                  Opening balance
                  <input
                    id="opening-balance-input"
                    type="text"
                    inputMode="decimal"
                    value={openingBalanceDraft}
                    onChange={(event) => setOpeningBalanceDraft(event.target.value)}
                    aria-invalid={Boolean(openingBalanceFieldErrors.openingBalance)}
                    aria-describedby={
                      openingBalanceFieldErrors.openingBalance
                        ? "opening-balance-error"
                        : undefined
                    }
                    autoFocus
                  />
                  {openingBalanceFieldErrors.openingBalance && (
                    <span id="opening-balance-error" className="opening-balance-field-error" role="alert">
                      {openingBalanceFieldErrors.openingBalance}
                    </span>
                  )}
                </label>

                <label className="opening-balance-field" htmlFor="opening-date-input">
                  Opening date <span>Optional</span>
                  <input
                    id="opening-date-input"
                    type="date"
                    value={openingDateDraft}
                    onChange={(event) => setOpeningDateDraft(event.target.value)}
                    aria-invalid={Boolean(openingBalanceFieldErrors.openingDate)}
                    aria-describedby={
                      openingBalanceFieldErrors.openingDate
                        ? "opening-date-error"
                        : undefined
                    }
                  />
                  {openingBalanceFieldErrors.openingDate && (
                    <span id="opening-date-error" className="opening-balance-field-error" role="alert">
                      {openingBalanceFieldErrors.openingDate}
                    </span>
                  )}
                </label>

                <label className="opening-balance-field opening-balance-field--full" htmlFor="opening-balance-reason">
                  Reason for change
                  <textarea
                    id="opening-balance-reason"
                    rows={3}
                    maxLength={500}
                    value={openingBalanceReason}
                    onChange={(event) => setOpeningBalanceReason(event.target.value)}
                    aria-invalid={Boolean(openingBalanceFieldErrors.reason)}
                    aria-describedby={
                      openingBalanceFieldErrors.reason
                        ? "opening-balance-reason-error"
                        : undefined
                    }
                  />
                  {openingBalanceFieldErrors.reason && (
                    <span id="opening-balance-reason-error" className="opening-balance-field-error" role="alert">
                      {openingBalanceFieldErrors.reason}
                    </span>
                  )}
                </label>
              </div>

              {openingBalanceError && (
                <p className="opening-balance-form-error" role="alert">
                  {openingBalanceError}
                </p>
              )}

              <div className="opening-balance-form-actions">
                <button
                  type="button"
                  className="opening-balance-cancel-btn"
                  onClick={closeOpeningBalanceEditor}
                  disabled={openingBalanceSaving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="opening-balance-save-btn"
                  disabled={openingBalanceSaving}
                >
                  {openingBalanceSaving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <div>
        <Link to="/customers" className="back-to-users-link">
          <ArrowLeft size={15} />
          <span>Back to customers</span>
        </Link>
      </div>
    </div>
  );
}
