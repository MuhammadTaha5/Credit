import { useEffect, useState } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import {
  getCreditReportRequest,
  type CreditReportData,
  type CreditReportFilters as FilterValues,
} from "../../api/creditReports";
import { getApiErrorMessage } from "../../api/client";
import { formatRs } from "../../utils/amountInWords";
import {
  getMostRecentSaturdayDateString,
  getTodayDateString,
} from "../../utils/date";
import { CreditReportFilters } from "./CreditReportFilters";
import "./CreditSummaryReport.css";

function formatAmount(value: string): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? formatRs(amount) : "Rs 0.00";
}

function initialFilters(): FilterValues {
  const to = getTodayDateString();
  return { from: getMostRecentSaturdayDateString(), to };
}

export function CreditSummaryReport() {
  const [filters, setFilters] = useState<FilterValues>(initialFilters);
  const [report, setReport] = useState<CreditReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    void getCreditReportRequest(filters)
      .then((result) => {
        if (active) setReport(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getApiErrorMessage(requestError, "Unable to load the credit summary."));
          setReport(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters, refreshKey]);

  const applyFilters = (nextFilters: FilterValues) => {
    setLoading(true);
    setError("");
    setReport(null);
    setFilters(nextFilters);
  };

  const retry = () => {
    setLoading(true);
    setError("");
    setRefreshKey((current) => current + 1);
  };

  const summary = report?.summary;
  const netClass = summary?.movementType === "DECREASED"
    ? "credit-report-value--positive"
    : summary?.movementType === "INCREASED"
      ? "credit-report-value--negative"
      : "credit-report-value--accent";

  return (
    <div className="credit-summary-report">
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

      <section className="credit-report-summary-grid" aria-label="Credit report summary">
        <article className="credit-report-summary-card">
          <span className="credit-report-summary-label">Credits Given</span>
          <strong className="credit-report-summary-value credit-report-value--credit">
            {loading && !summary ? "—" : formatAmount(summary?.totalCredits ?? "0")}
          </strong>
          <small>{filters.from} → {filters.to}</small>
        </article>
        <article className="credit-report-summary-card">
          <span className="credit-report-summary-label">Payments Received</span>
          <strong className="credit-report-summary-value credit-report-value--payment">
            {loading && !summary ? "—" : formatAmount(summary?.totalPayments ?? "0")}
          </strong>
          <small>{filters.from} → {filters.to}</small>
        </article>
        <article className="credit-report-summary-card">
          <span className="credit-report-summary-label">Net Movement</span>
          <strong className={`credit-report-summary-value ${netClass}`}>
            {loading && !summary ? "—" : formatAmount(summary?.netMovement ?? "0")}
          </strong>
          <small>
            {summary?.movementType === "DECREASED"
              ? "Receivables decreased"
              : summary?.movementType === "INCREASED"
                ? "Receivables increased"
                : summary ? "No net movement" : " "}
          </small>
        </article>
        <article className="credit-report-summary-card">
          <span className="credit-report-summary-label">Customers with New Credit</span>
          <strong className="credit-report-summary-value credit-report-value--accent">
            {loading && !summary ? "—" : (summary?.customersWithNewCredit ?? 0)}
          </strong>
          <small>Distinct customers</small>
        </article>
      </section>

      <section className="credit-report-table-card">
        <div className="credit-report-section-heading">
          <div>
            <h2>Daily Breakdown</h2>
            <p>Credit issued and payments received by date</p>
          </div>
          {loading && <span className="credit-report-loading">Loading report…</span>}
        </div>
        <div className="credit-report-table-wrap">
          <table className="credit-report-table credit-summary-table">
            <thead>
              <tr>
                <th>Date</th>
                <th className="credit-report-align-right">Credit Given</th>
                <th className="credit-report-align-right">Payments</th>
                <th className="credit-report-align-right">Net</th>
              </tr>
            </thead>
            <tbody>
              {report?.dailyBreakdown.map((row) => (
                <tr key={row.date}>
                  <td>{row.date}</td>
                  <td className="credit-report-align-right credit-report-amount--credit">
                    {formatAmount(row.creditGiven)}
                  </td>
                  <td className="credit-report-align-right credit-report-amount--payment">
                    {formatAmount(row.paymentsReceived)}
                  </td>
                  <td className={`credit-report-align-right credit-report-amount--net ${
                    Number(row.netMovement) >= 0 ? "is-positive" : "is-negative"
                  }`}>
                    {formatAmount(row.netMovement)}
                  </td>
                </tr>
              ))}
              {!loading && report?.dailyBreakdown.length === 0 && (
                <tr>
                  <td className="credit-report-empty" colSpan={4}>
                    No credit or payment activity for this date range.
                  </td>
                </tr>
              )}
              {loading && !report && (
                <tr><td className="credit-report-empty" colSpan={4}>Loading daily totals…</td></tr>
              )}
              {error && !report && (
                <tr><td className="credit-report-empty" colSpan={4}>Report data is unavailable.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
