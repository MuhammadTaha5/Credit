import { useEffect, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Paperclip,
  X,
} from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import {
  fetchLedgerProofBlobUrl,
  getCustomerLedgerRequest,
} from "../api/ledger";
import type {
  CreditPaymentStatus,
  LedgerPagination,
  LedgerSummary,
  LedgerTransaction,
  LedgerTypeFilter,
} from "../types/ledger";
import { formatRs } from "../utils/amountInWords";
import "./CustomerLedger.css";

interface CustomerLedgerProps {
  customerId: number;
  refreshSignal: number;
}

const DEFAULT_PAGINATION: LedgerPagination = {
  page: 1,
  limit: 25,
  totalRecords: 0,
  totalPages: 0,
};

function formatShortDate(value: string | null): string {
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

function getStatusClass(status: CreditPaymentStatus): string {
  if (status === "Paid") return "paid";
  if (status === "Partially Paid") return "partial";
  return "unpaid";
}

function formatLedgerBalance(value: string): string {
  const num = Number(value);
  if (num < 0) {
    return `${formatRs(value)} (Advance)`;
  }
  return formatRs(value);
}

export function CustomerLedger({
  customerId,
  refreshSignal,
}: CustomerLedgerProps) {
  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [typeFilter, setTypeFilter] = useState<LedgerTypeFilter>("all");

  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  const [summary, setSummary] = useState<LedgerSummary | null>(null);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [pagination, setPagination] =
    useState<LedgerPagination>(DEFAULT_PAGINATION);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [evidenceTx, setEvidenceTx] = useState<LedgerTransaction | null>(null);
  const [proofBlobUrl, setProofBlobUrl] = useState("");
  const [proofLoading, setProofLoading] = useState(false);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    let active = true;

    const fetchLedger = async () => {
      try {
        const data = await getCustomerLedgerRequest(customerId, {
          from: appliedFrom || undefined,
          to: appliedTo || undefined,
          type: typeFilter,
          page,
          limit,
        });

        if (active) {
          setSummary(data.summary);
          setTransactions(data.transactions);
          setPagination(data.pagination);
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(
            getApiErrorMessage(err, "Unable to load customer ledger.")
          );
          setTransactions([]);
          setPagination(DEFAULT_PAGINATION);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchLedger();

    return () => {
      active = false;
    };
  }, [customerId, appliedFrom, appliedTo, typeFilter, page, limit, refreshSignal]);

  useEffect(() => {
    if (!evidenceTx) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setEvidenceTx(null);
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [evidenceTx]);

  useEffect(() => {
    const proofPath = evidenceTx?.proofUrl;
    if (!proofPath) {
      return;
    }

    let active = true;
    let createdUrl = "";

    const loadProof = async () => {
      try {
        const url = await fetchLedgerProofBlobUrl(proofPath);
        if (active) {
          createdUrl = url;
          setProofBlobUrl(url);
          setImageError(false);
        } else {
          URL.revokeObjectURL(url);
        }
      } catch {
        if (active) {
          setImageError(true);
        }
      } finally {
        if (active) {
          setProofLoading(false);
        }
      }
    };

    void loadProof();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [evidenceTx]);

  const handleFilterSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (fromInput && toInput && fromInput > toInput) {
      setError("'From' date cannot be after 'To' date.");
      return;
    }

    setLoading(true);
    setError("");
    setAppliedFrom(fromInput);
    setAppliedTo(toInput);
    setPage(1);
  };

  const handleClearFilters = () => {
    setLoading(true);
    setError("");
    setFromInput("");
    setToInput("");
    setAppliedFrom("");
    setAppliedTo("");
    setTypeFilter("all");
    setPage(1);
  };

  const openEvidenceModal = (tx: LedgerTransaction) => {
    setImageError(false);
    setProofBlobUrl("");
    setProofLoading(true);
    setEvidenceTx(tx);
  };

  const closeEvidenceModal = () => {
    setEvidenceTx(null);
    setProofBlobUrl("");
    setProofLoading(false);
    setImageError(false);
  };

  const hasActiveFilters = Boolean(
    appliedFrom || appliedTo || typeFilter !== "all"
  );

  const startItem =
    pagination.totalRecords === 0
      ? 0
      : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(
    pagination.page * pagination.limit,
    pagination.totalRecords
  );

  return (
    <section className="ledger-card">
      <div className="ledger-header">
        <h2>Ledger</h2>

        <form onSubmit={handleFilterSubmit} className="ledger-filter-form">
          <div className="ledger-filter-item">
            <label htmlFor="ledger-from">From</label>
            <input
              id="ledger-from"
              type="date"
              value={fromInput}
              onChange={(event) => setFromInput(event.target.value)}
            />
          </div>

          <div className="ledger-filter-item">
            <label htmlFor="ledger-to">To</label>
            <input
              id="ledger-to"
              type="date"
              value={toInput}
              onChange={(event) => setToInput(event.target.value)}
            />
          </div>

          <div className="ledger-filter-item">
            <label htmlFor="ledger-type">Type</label>
            <select
              id="ledger-type"
              value={typeFilter}
              onChange={(event) => {
                setLoading(true);
                setError("");
                setTypeFilter(event.target.value as LedgerTypeFilter);
                setPage(1);
              }}
            >
              <option value="all">All</option>
              <option value="credit">Credit</option>
              <option value="payment">Payment</option>
              <option value="opening">Opening</option>
            </select>
          </div>

          <button
            type="submit"
            className="ledger-filter-btn"
            disabled={loading}
          >
            Filter
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              className="ledger-clear-btn"
              onClick={handleClearFilters}
            >
              Clear
            </button>
          )}
        </form>
      </div>

      {summary && (
        <div className="ledger-summary-strip">
          <span>
            Total Debit: <strong>{formatRs(summary.totalDebit)}</strong>
          </span>
          <span>
            Total Credit: <strong>{formatRs(summary.totalCredit)}</strong>
          </span>
          <span>
            Closing Balance:{" "}
            <strong>{formatLedgerBalance(summary.closingBalance)}</strong>
          </span>
        </div>
      )}

      {error ? (
        <div className="users-feedback users-feedback--error" role="alert">
          <span>{error}</span>
        </div>
      ) : loading ? (
        <div className="users-feedback" role="status">
          <div className="auth-loading-spinner" />
          <span>Loading ledger...</span>
        </div>
      ) : transactions.length === 0 ? (
        <div className="users-feedback">
          <p className="users-empty-title">No ledger transactions found</p>
          <p className="users-empty-subtitle">
            {hasActiveFilters
              ? "Try adjusting your date range or transaction type."
              : "Credits, payments, and opening balances will appear here."}
          </p>
        </div>
      ) : (
        <>
          <div className="ledger-table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>DATE</th>
                  <th>TYPE</th>
                  <th>BILL / INVOICE</th>
                  <th>DESCRIPTION</th>
                  <th className="ledger-th-right">DEBIT</th>
                  <th className="ledger-th-right">CREDIT</th>
                  <th className="ledger-th-right">BALANCE</th>
                  <th>DUE</th>
                  <th>STATUS</th>
                  <th>PROOF</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => {
                  const hasDebit = Number(tx.debit) > 0;
                  const hasCredit = Number(tx.credit) > 0;

                  return (
                    <tr
                      key={tx.id}
                      className={
                        tx.type === "opening" ? "ledger-row--opening" : ""
                      }
                    >
                      <td className="ledger-date-cell">{tx.date}</td>
                      <td>
                        <span
                          className={`ledger-type-badge ledger-type-badge--${tx.type}`}
                        >
                          {tx.type.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        {tx.billNo ? (
                          <div className="ledger-bill-cell">
                            <span>{tx.billNo}</span>
                            {tx.invoiceNo && (
                              <span className="ledger-invoice-sub">
                                Inv: {tx.invoiceNo}
                              </span>
                            )}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{tx.description || "—"}</td>
                      <td className="ledger-num-cell">
                        {hasDebit ? formatRs(tx.debit) : ""}
                      </td>
                      <td className="ledger-num-cell">
                        {hasCredit ? formatRs(tx.credit) : ""}
                      </td>
                      <td className="ledger-balance-cell">
                        {formatLedgerBalance(tx.balance)}
                      </td>
                      <td className="ledger-date-cell">
                        {formatShortDate(tx.dueDate)}
                      </td>
                      <td>
                        {tx.status ? (
                          <span
                            className={`ledger-status-badge ledger-status-badge--${getStatusClass(
                              tx.status
                            )}`}
                          >
                            {tx.status === "Paid" && <Check size={11} />}
                            <span>{tx.status.toUpperCase()}</span>
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {tx.proofUrl ? (
                          <button
                            type="button"
                            className="ledger-proof-btn"
                            onClick={() => openEvidenceModal(tx)}
                          >
                            <Paperclip size={12} />
                            <span>View</span>
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="ledger-mobile-list">
            {transactions.map((tx) => {
              const hasDebit = Number(tx.debit) > 0;
              const hasCredit = Number(tx.credit) > 0;

              return (
                <article key={`m-${tx.id}`} className="ledger-mobile-card">
                  <div className="ledger-mobile-top">
                    <span
                      className={`ledger-type-badge ledger-type-badge--${tx.type}`}
                    >
                      {tx.type.toUpperCase()}
                    </span>
                    <span className="ledger-date-cell">{tx.date}</span>
                  </div>

                  <div className="ledger-mobile-amounts">
                    <span>
                      {hasDebit
                        ? `Debit: ${formatRs(tx.debit)}`
                        : hasCredit
                          ? `Credit: ${formatRs(tx.credit)}`
                          : "—"}
                    </span>
                    <strong>Bal: {formatLedgerBalance(tx.balance)}</strong>
                  </div>

                  {(tx.billNo || tx.description) && (
                    <div className="ledger-mobile-bottom">
                      <span>
                        {tx.billNo ? `#${tx.billNo}` : ""}
                        {tx.billNo && tx.description ? " · " : ""}
                        {tx.description || ""}
                      </span>
                    </div>
                  )}

                  <div className="ledger-mobile-bottom">
                    <span>
                      {tx.dueDate ? `Due: ${formatShortDate(tx.dueDate)}` : ""}
                    </span>
                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                      {tx.status && (
                        <span
                          className={`ledger-status-badge ledger-status-badge--${getStatusClass(
                            tx.status
                          )}`}
                        >
                          {tx.status === "Paid" && <Check size={11} />}
                          <span>{tx.status.toUpperCase()}</span>
                        </span>
                      )}
                      {tx.proofUrl && (
                        <button
                          type="button"
                          className="ledger-proof-btn"
                          onClick={() => openEvidenceModal(tx)}
                        >
                          <Paperclip size={12} />
                          <span>View</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <div className="customers-footer-bar">
        <div className="users-pagination-info">
          <span>
            Showing {startItem}–{endItem} of {pagination.totalRecords}
          </span>
          <select
            className="users-limit-select"
            value={limit}
            onChange={(event) => {
              setLoading(true);
              setError("");
              setLimit(Number(event.target.value));
              setPage(1);
            }}
            aria-label="Ledger rows per page"
          >
            <option value={10}>10 / page</option>
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
          </select>
        </div>

        <div className="users-pagination-buttons">
          <button
            type="button"
            className="users-page-btn"
            disabled={pagination.page <= 1 || loading}
            onClick={() => {
              setLoading(true);
              setError("");
              setPage((prev) => Math.max(1, prev - 1));
            }}
          >
            <ChevronLeft size={15} />
            <span>Previous</span>
          </button>

          <span className="users-page-indicator">
            Page {pagination.totalPages === 0 ? 0 : pagination.page} of{" "}
            {pagination.totalPages}
          </span>

          <button
            type="button"
            className="users-page-btn"
            disabled={pagination.page >= pagination.totalPages || loading}
            onClick={() => {
              setLoading(true);
              setError("");
              setPage((prev) => prev + 1);
            }}
          >
            <span>Next</span>
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {evidenceTx && evidenceTx.proofUrl && (
        <div
          className="evidence-modal-backdrop"
          role="presentation"
          onClick={closeEvidenceModal}
        >
          <div
            className="evidence-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="evidence-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="evidence-modal-header">
              <div>
                <h3 id="evidence-modal-title">
                  Bill Evidence
                  {evidenceTx.billNo ? ` — #${evidenceTx.billNo}` : ""}
                </h3>
                <div className="evidence-modal-meta">
                  {evidenceTx.date}
                  {evidenceTx.invoiceNo ? ` · Inv: ${evidenceTx.invoiceNo}` : ""}
                  {Number(evidenceTx.debit) > 0
                    ? ` · ${formatRs(evidenceTx.debit)}`
                    : ""}
                </div>
              </div>

              <div className="evidence-modal-actions">
                {proofBlobUrl && (
                  <a
                    href={proofBlobUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="evidence-open-tab"
                  >
                    <ExternalLink size={13} />
                    <span>Open</span>
                  </a>
                )}
                <button
                  type="button"
                  className="evidence-modal-close"
                  onClick={closeEvidenceModal}
                  aria-label="Close bill evidence"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="evidence-modal-body">
              {proofLoading ? (
                <div className="auth-loading-spinner" role="status" />
              ) : imageError || !proofBlobUrl ? (
                <div className="error-message" role="alert">
                  Unable to load bill image. Make sure you are signed in and the
                  file exists on the server.
                </div>
              ) : (
                <img
                  src={proofBlobUrl}
                  alt={`Bill evidence ${evidenceTx.billNo || ""}`}
                  className="evidence-modal-img"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
