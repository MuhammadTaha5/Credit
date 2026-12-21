import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Image as ImageIcon,
  RefreshCw,
  X,
} from "lucide-react";
import {
  getPaymentReportProofRequest,
  getPaymentReportRequest,
  type PaymentReportData,
} from "../../api/paymentReports";
import { getApiErrorMessage } from "../../api/client";
import type { PaymentMode } from "../../types/payments";
import { formatRs } from "../../utils/amountInWords";
import {
  getMostRecentSaturdayDateString,
  getTodayDateString,
} from "../../utils/date";
import {
  PaymentReportFilters,
  type PaymentReportFilterValues,
} from "./PaymentReportFilters";
import "./PaymentReport.css";

const PAGE_SIZE_OPTIONS = [20, 50, 100];

function formatAmount(value: string): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? formatRs(amount) : "Rs 0.00";
}

function initialFilters(): PaymentReportFilterValues {
  const to = getTodayDateString();
  return { from: getMostRecentSaturdayDateString(), to };
}

function modeClass(mode: PaymentMode): string {
  return mode.toLowerCase().replace(/\s+/g, "-");
}

export function PaymentReport() {
  const [filters, setFilters] = useState<PaymentReportFilterValues>(initialFilters);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [report, setReport] = useState<PaymentReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [proofLoadingId, setProofLoadingId] = useState<number | null>(null);
  const [proofError, setProofError] = useState("");
  const [proofImageUrl, setProofImageUrl] = useState<string | null>(null);
  const [proofDescription, setProofDescription] = useState("");

  useEffect(() => {
    let active = true;
    void getPaymentReportRequest({ ...filters, page, limit })
      .then((result) => {
        if (active) setReport(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getApiErrorMessage(requestError, "Unable to load payment report."));
          setReport(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters, page, limit, refreshKey]);

  useEffect(() => {
    if (!proofImageUrl) return;
    return () => URL.revokeObjectURL(proofImageUrl);
  }, [proofImageUrl]);

  const applyFilters = (nextFilters: PaymentReportFilterValues) => {
    setLoading(true);
    setError("");
    setReport(null);
    setPage(1);
    setFilters(nextFilters);
  };

  const retry = () => {
    setLoading(true);
    setError("");
    setRefreshKey((current) => current + 1);
  };

  const openProof = async (
    customerId: number,
    paymentId: number,
    customerName: string
  ) => {
    setProofLoadingId(paymentId);
    setProofError("");
    setProofImageUrl(null);
    try {
      const proof = await getPaymentReportProofRequest(customerId, paymentId);
      setProofDescription(`Payment proof for ${customerName}`);
      setProofImageUrl(URL.createObjectURL(proof));
    } catch (requestError) {
      setProofError(getApiErrorMessage(requestError, "Unable to load payment proof."));
    } finally {
      setProofLoadingId(null);
    }
  };

  const currentPage = report?.pagination.page ?? page;
  const total = report?.pagination.total ?? 0;
  const totalPages = report?.pagination.totalPages ?? 0;
  const startItem = total === 0 ? 0 : (currentPage - 1) * limit + 1;
  const endItem = Math.min(currentPage * limit, total);
  const visibleModeBreakdown = (report?.summary.modeBreakdown ?? []).filter(
    (item) => item.count > 0 || filters.mode === item.mode
  );

  return (
    <div className="payment-report">
      <PaymentReportFilters onApply={applyFilters} loading={loading} />

      {error && (
        <div className="credit-report-error" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
          <button type="button" onClick={retry} disabled={loading}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}
      {proofError && (
        <div className="credit-report-error" role="alert">
          <AlertCircle size={17} />
          <span>{proofError}</span>
          <button type="button" onClick={() => setProofError("")}>Dismiss</button>
        </div>
      )}

      <section className="payment-report-summary-grid" aria-label="Payment report summary">
        <article className="credit-report-summary-card">
          <span className="credit-report-summary-label">Total Received</span>
          <strong className="credit-report-summary-value payment-report-total">
            {loading && !report ? "—" : formatAmount(report?.summary.totalReceived ?? "0")}
          </strong>
          <small>{filters.from} → {filters.to}</small>
        </article>
        <article className="credit-report-summary-card">
          <span className="credit-report-summary-label">Number of Payments</span>
          <strong className="credit-report-summary-value credit-report-value--accent">
            {loading && !report ? "—" : (report?.summary.totalPayments ?? 0)}
          </strong>
          <small>Matching payments</small>
        </article>
        {visibleModeBreakdown.map((item) => (
          <article className="credit-report-summary-card" key={item.mode}>
            <span className="credit-report-summary-label">{item.mode}</span>
            <strong className="credit-report-summary-value payment-report-mode-total">
              {formatAmount(item.amount)}
            </strong>
            <small>{item.count} {item.count === 1 ? "payment" : "payments"}</small>
          </article>
        ))}
      </section>

      <section className="credit-report-table-card">
        <div className="credit-report-section-heading">
          <div>
            <h2>Payments Received</h2>
            <p>{filters.from} to {filters.to}</p>
          </div>
          <div className="payment-report-table-actions">
            {loading && <span className="credit-report-loading">Loading report…</span>}
            <label className="credit-entries-page-size">
              Rows
              <select
                value={limit}
                disabled={loading}
                onChange={(event) => {
                  setLoading(true);
                  setError("");
                  setReport(null);
                  setPage(1);
                  setLimit(Number(event.target.value));
                }}
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
              per page
            </label>
          </div>
        </div>
        <div className="credit-report-table-wrap">
          <table className="credit-report-table payment-report-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Customer</th>
                <th>Mode</th>
                <th>Note</th>
                <th>Batch</th>
                <th className="credit-report-align-right">Amount</th>
                <th>Proof</th>
              </tr>
            </thead>
            <tbody>
              {report?.payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{payment.date}</td>
                  <td>
                    <Link
                      className="credit-entry-customer-link"
                      to={`/customers/${payment.customer.id}`}
                    >
                      {payment.customer.name}
                    </Link>
                    <small className="credit-entry-phone">{payment.customer.phone}</small>
                  </td>
                  <td>
                    <span className={`payment-report-mode-badge payment-report-mode-badge--${modeClass(payment.mode)}`}>
                      {payment.mode}
                    </span>
                  </td>
                  <td className="payment-report-note">{payment.description || "—"}</td>
                  <td>
                    {payment.batchId
                      ? <span title={payment.batchId}>{payment.batchId.slice(0, 8)}</span>
                      : "—"}
                  </td>
                  <td className="credit-report-align-right payment-report-amount">
                    {formatAmount(payment.amount)}
                  </td>
                  <td>
                    {payment.hasProof ? (
                      <button
                        type="button"
                        className="credit-entry-image-button"
                        onClick={() => void openProof(
                          payment.customer.id,
                          payment.id,
                          payment.customer.name
                        )}
                        disabled={proofLoadingId !== null}
                      >
                        <Eye size={14} />
                        {proofLoadingId === payment.id ? "Loading…" : "View"}
                      </button>
                    ) : (
                      <span className="credit-entry-no-image">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && report?.payments.length === 0 && (
                <tr>
                  <td className="credit-report-empty" colSpan={7}>
                    No payments match these filters.
                  </td>
                </tr>
              )}
              {loading && !report && (
                <tr><td className="credit-report-empty" colSpan={7}>Loading payments…</td></tr>
              )}
              {error && !report && (
                <tr><td className="credit-report-empty" colSpan={7}>Report data is unavailable.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="credit-entries-pagination">
          <span>
            {loading
              ? "Loading payments…"
              : total === 0
                ? "No payments"
                : `Showing ${startItem}–${endItem} of ${total}`}
          </span>
          <div>
            <button
              type="button"
              aria-label="Previous page"
              onClick={() => {
                setLoading(true);
                setError("");
                setReport(null);
                setPage((current) => Math.max(1, current - 1));
              }}
              disabled={loading || currentPage <= 1}
            >
              <ChevronLeft size={16} /> Previous
            </button>
            <span>Page {currentPage} of {Math.max(totalPages, 1)}</span>
            <button
              type="button"
              aria-label="Next page"
              onClick={() => {
                setLoading(true);
                setError("");
                setReport(null);
                setPage((current) => current + 1);
              }}
              disabled={loading || totalPages === 0 || currentPage >= totalPages}
            >
              Next <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>

      {proofImageUrl && (
        <div
          className="credit-entry-image-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setProofImageUrl(null);
          }}
        >
          <section
            className="credit-entry-image-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={proofDescription}
          >
            <div className="credit-entry-image-dialog-heading">
              <span><ImageIcon size={17} />{proofDescription}</span>
              <button
                type="button"
                onClick={() => setProofImageUrl(null)}
                aria-label="Close payment proof"
              >
                <X size={18} />
              </button>
            </div>
            <img src={proofImageUrl} alt={proofDescription} />
          </section>
        </div>
      )}
    </div>
  );
}
