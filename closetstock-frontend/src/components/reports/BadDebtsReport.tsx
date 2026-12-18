import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, RefreshCw } from "lucide-react";
import {
  getBadDebtsReportRequest,
  type BadDebtsReportData,
  type BadDebtsReportQuery,
} from "../../api/badDebtsReport";
import { getApiErrorMessage } from "../../api/client";
import { formatRs } from "../../utils/amountInWords";
import "./BadDebtsReport.css";

const MONTH_OPTIONS: BadDebtsReportQuery["months"][] = [6, 12, 24, 36];

function formatAmount(value: string | number): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? formatRs(amount) : "Rs 0.00";
}

function formatDate(value: string | null): string {
  return value || "No payment recorded";
}

export function BadDebtsReport() {
  const [months, setMonths] = useState<BadDebtsReportQuery["months"]>(6);
  const [minBalanceInput, setMinBalanceInput] = useState("0");
  const [filters, setFilters] = useState<BadDebtsReportQuery>({
    months: 6,
    minBalance: 0,
  });
  const [report, setReport] = useState<BadDebtsReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    void getBadDebtsReportRequest(filters)
      .then((result) => {
        if (active) setReport(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getApiErrorMessage(requestError, "Unable to load the bad debts report."));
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

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const minBalance = Number(minBalanceInput);
    if (!Number.isFinite(minBalance) || minBalance < 0) {
      setError("Enter a minimum balance of zero or more.");
      return;
    }

    setLoading(true);
    setError("");
    setReport(null);
    setFilters({ months, minBalance });
    setRefreshKey((current) => current + 1);
  };

  const retry = () => {
    setLoading(true);
    setError("");
    setRefreshKey((current) => current + 1);
  };

  return (
    <div className="bad-debts-report">
      <form className="bad-debts-filters" onSubmit={applyFilters}>
        <div className="bad-debts-filter-controls">
          <label>
            <span>Unpaid for at least</span>
            <select
              value={months}
              disabled={loading}
              onChange={(event) => setMonths(Number(event.target.value) as BadDebtsReportQuery["months"])}
            >
              {MONTH_OPTIONS.map((option) => (
                <option key={option} value={option}>{option} months</option>
              ))}
            </select>
          </label>
          <label>
            <span>Min balance (Rs)</span>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={minBalanceInput}
              disabled={loading}
              onChange={(event) => setMinBalanceInput(event.target.value)}
            />
          </label>
          <button type="submit" disabled={loading}>
            {loading ? "Loading…" : "Apply Filter"}
          </button>
        </div>
      </form>

      {error && (
        <div className="bad-debts-error" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
          <button type="button" onClick={retry} disabled={loading}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}

      <section className="bad-debts-summary-grid" aria-label="Bad debts report summary">
        <article className="bad-debts-summary-card bad-debts-summary-card--amount">
          <span className="bad-debts-summary-label">Total bad debt</span>
          <strong>
            {loading && !report ? "—" : formatAmount(report?.totalBadDebt ?? "0")}
          </strong>
          <small>Outstanding balance from matching customers</small>
        </article>
        <article className="bad-debts-summary-card">
          <span className="bad-debts-summary-label">Customers</span>
          <strong className="bad-debts-customer-count">
            {loading && !report ? "—" : (report?.totalCustomers ?? 0)}
          </strong>
          <small>With no payment in {report?.months ?? filters.months} months</small>
        </article>
        <article className="bad-debts-cutoff-card">
          <span className="bad-debts-summary-label">Cut-off date</span>
          <strong className="bad-debts-cutoff-date">
            {report ? formatDate(report.cutoffDate) : loading ? "—" : "Unavailable"}
          </strong>
          <small>{report?.message ?? "Customers with payments before this date are included."}</small>
        </article>
      </section>

      <section className="bad-debts-results-card" aria-labelledby="bad-debts-results-title">
        <div className="bad-debts-section-heading">
          <div>
            <h2 id="bad-debts-results-title">
              {report
                ? `Customers with no payment in ${report.months} months (cut-off ${report.cutoffDate ?? "—"})`
                : "Customers with no recent payment"}
            </h2>
            {report && report.customers.length > 0 && (
              <p>Balances are ordered from highest to lowest.</p>
            )}
          </div>
          {loading && <span className="bad-debts-loading" role="status">Loading report…</span>}
        </div>

        {report && report.customers.length === 0 ? (
          <div className="bad-debts-empty" role="status">
            Great news — no bad debts found for this threshold.
          </div>
        ) : (
          <div className="bad-debts-table-wrap">
            <table className="bad-debts-table">
              <thead>
                <tr>
                  <th scope="col">Customer</th>
                  <th scope="col">Phone</th>
                  <th scope="col" className="bad-debts-align-right">Outstanding balance</th>
                  <th scope="col">Last payment</th>
                </tr>
              </thead>
              <tbody>
                {report?.customers.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <Link to={`/customers/${customer.id}`}>{customer.name}</Link>
                    </td>
                    <td>{customer.phone || "—"}</td>
                    <td className="bad-debts-align-right bad-debts-amount">
                      {formatAmount(customer.outstandingBalance)}
                    </td>
                    <td>{formatDate(customer.lastPaymentDate)}</td>
                  </tr>
                ))}
                {loading && !report && (
                  <tr><td className="bad-debts-table-message" colSpan={4}>Loading customers…</td></tr>
                )}
                {error && !report && !loading && (
                  <tr><td className="bad-debts-table-message" colSpan={4}>Report data is unavailable.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
