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
  getCreditEntriesReportRequest,
  getCreditEntryImageRequest,
  type CreditEntriesReportData,
  type CreditReportFilters as FilterValues,
} from "../../api/creditReports";
import { getApiErrorMessage } from "../../api/client";
import { formatRs } from "../../utils/amountInWords";
import {
  getMostRecentSaturdayDateString,
  getTodayDateString,
} from "../../utils/date";
import { CreditReportFilters } from "./CreditReportFilters";
import "./CreditEntriesReport.css";

const PAGE_SIZE_OPTIONS = [20, 50, 100];

function formatAmount(value: string): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? formatRs(amount) : "Rs 0.00";
}

function initialFilters(): FilterValues {
  const to = getTodayDateString();
  return { from: getMostRecentSaturdayDateString(), to };
}

export function CreditEntriesReport() {
  const [filters, setFilters] = useState<FilterValues>(initialFilters);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [report, setReport] = useState<CreditEntriesReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [imageLoadingId, setImageLoadingId] = useState<number | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageDescription, setImageDescription] = useState("");
  const [imageError, setImageError] = useState("");

  useEffect(() => {
    let active = true;

    void getCreditEntriesReportRequest({ ...filters, page, limit })
      .then((result) => {
        if (active) setReport(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getApiErrorMessage(requestError, "Unable to load credit entries."));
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
    if (!imageUrl) return;
    return () => URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  const applyFilters = (nextFilters: FilterValues) => {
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

  const openBillImage = async (
    customerId: number,
    creditId: number,
    billNo: string
  ) => {
    setImageLoadingId(creditId);
    setImageError("");
    setImageUrl(null);
    try {
      const image = await getCreditEntryImageRequest(customerId, creditId);
      setImageDescription(`Bill image for bill ${billNo}`);
      setImageUrl(URL.createObjectURL(image));
    } catch (requestError) {
      setImageError(getApiErrorMessage(requestError, "Unable to load the bill image."));
    } finally {
      setImageLoadingId(null);
    }
  };

  const total = report?.pagination.total ?? 0;
  const totalPages = report?.pagination.totalPages ?? 0;
  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);

  return (
    <div className="credit-entries-report">
      <CreditReportFilters onApply={applyFilters} loading={loading} />

      {error && (
        <div className="credit-report-error" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
          <button
            type="button"
            onClick={retry}
            disabled={loading}
          >
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}
      {imageError && (
        <div className="credit-report-error" role="alert">
          <AlertCircle size={17} />
          <span>{imageError}</span>
          <button type="button" onClick={() => setImageError("")}>Dismiss</button>
        </div>
      )}

      <section className="credit-entries-summary-grid" aria-label="Credit entry summary">
        <article className="credit-report-summary-card">
          <span className="credit-report-summary-label">Total Credit Given</span>
          <strong className="credit-report-summary-value credit-report-value--credit">
            {loading && !report ? "—" : formatAmount(report?.summary.totalCredit ?? "0")}
          </strong>
          <small>{filters.from} → {filters.to}</small>
        </article>
        <article className="credit-report-summary-card">
          <span className="credit-report-summary-label">Number of Entries</span>
          <strong className="credit-report-summary-value credit-report-value--accent">
            {loading && !report ? "—" : (report?.summary.totalEntries ?? 0)}
          </strong>
          <small>Matching credit entries</small>
        </article>
      </section>

      <section className="credit-report-table-card">
        <div className="credit-report-section-heading">
          <div>
            <h2>Credit Entries</h2>
            <p>{filters.from} to {filters.to}</p>
          </div>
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
        <div className="credit-report-table-wrap">
          <table className="credit-report-table credit-entries-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Customer</th>
                <th>Bill</th>
                <th>Invoice</th>
                <th>Description</th>
                <th className="credit-report-align-right">Amount</th>
                <th>Image</th>
              </tr>
            </thead>
            <tbody>
              {report?.entries.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.date}</td>
                  <td>
                    <Link
                      className="credit-entry-customer-link"
                      to={`/customers/${entry.customer.id}`}
                    >
                      {entry.customer.name}
                    </Link>
                    <small className="credit-entry-phone">{entry.customer.phone}</small>
                  </td>
                  <td>{entry.billNo || "—"}</td>
                  <td>{entry.invoiceNo || "—"}</td>
                  <td className="credit-entry-description">{entry.description || "—"}</td>
                  <td className="credit-report-align-right credit-report-amount--credit credit-entry-amount">
                    {formatAmount(entry.amount)}
                  </td>
                  <td>
                    {entry.hasImage ? (
                      <button
                        type="button"
                        className="credit-entry-image-button"
                        onClick={() => void openBillImage(entry.customer.id, entry.id, entry.billNo)}
                        disabled={imageLoadingId !== null}
                      >
                        <Eye size={14} />
                        {imageLoadingId === entry.id ? "Loading…" : "View"}
                      </button>
                    ) : (
                      <span className="credit-entry-no-image">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && report?.entries.length === 0 && (
                <tr>
                  <td className="credit-report-empty" colSpan={7}>
                    No credit entries match these filters.
                  </td>
                </tr>
              )}
              {loading && !report && (
                <tr><td className="credit-report-empty" colSpan={7}>Loading credit entries…</td></tr>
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
              ? "Loading entries…"
              : total === 0
                ? "No entries"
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
              disabled={loading || page <= 1}
            >
              <ChevronLeft size={16} /> Previous
            </button>
            <span>Page {page} of {Math.max(totalPages, 1)}</span>
            <button
              type="button"
              aria-label="Next page"
              onClick={() => {
                setLoading(true);
                setError("");
                setReport(null);
                setPage((current) => current + 1);
              }}
              disabled={loading || totalPages === 0 || page >= totalPages}
            >
              Next <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>

      {imageUrl && (
        <div
          className="credit-entry-image-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setImageUrl(null);
          }}
        >
          <section
            className="credit-entry-image-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={imageDescription}
          >
            <div className="credit-entry-image-dialog-heading">
              <span><ImageIcon size={17} />{imageDescription}</span>
              <button
                type="button"
                onClick={() => setImageUrl(null)}
                aria-label="Close bill image"
              >
                <X size={18} />
              </button>
            </div>
            <img src={imageUrl} alt={imageDescription} />
          </section>
        </div>
      )}
    </div>
  );
}
