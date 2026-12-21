import { useState } from "react";
import type { CreditReportFilters as FilterValues } from "../../api/creditReports";
import type { CustomerListItem } from "../../types/customers";
import {
  getMostRecentSaturdayDateString,
  getTodayDateString,
} from "../../utils/date";
import { ReportCustomerPicker } from "./ReportCustomerPicker";
import "./CreditReportFilters.css";

interface CreditReportFiltersProps {
  onApply: (filters: FilterValues) => void;
  loading: boolean;
  showCustomer?: boolean;
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

export function CreditReportFilters({
  onApply,
  loading,
  showCustomer = true,
}: CreditReportFiltersProps) {
  const [initialRange] = useState(() => {
    const to = getTodayDateString();
    return { from: getMostRecentSaturdayDateString(), to };
  });
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [customer, setCustomer] = useState<CustomerListItem | null>(null);
  const [error, setError] = useState("");

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValidDate(from) || !isValidDate(to)) {
      setError("Enter valid From and To dates.");
      return;
    }
    if (from > to) {
      setError("From date cannot be after To date.");
      return;
    }
    setError("");
    onApply({
      from,
      to,
      ...(showCustomer && customer ? { customerId: customer.id } : {}),
    });
  };

  return (
    <form className="credit-report-filter-card" onSubmit={handleSubmit} noValidate>
      <div className="credit-report-filter-fields">
        <div className="credit-report-filter-field">
          <label htmlFor="credit-report-from">From <span>*</span></label>
          <input
            id="credit-report-from"
            type="date"
            required
            value={from}
            disabled={loading}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>
        <div className="credit-report-filter-field">
          <label htmlFor="credit-report-to">To <span>*</span></label>
          <input
            id="credit-report-to"
            type="date"
            required
            value={to}
            disabled={loading}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
        {showCustomer && (
          <div className="credit-report-filter-field credit-report-filter-field--customer">
            <label>Customer <span className="credit-report-optional">(optional)</span></label>
            <ReportCustomerPicker
              customer={customer}
              onSelect={setCustomer}
              disabled={loading}
            />
          </div>
        )}
        <button type="submit" className="credit-report-apply-button" disabled={loading}>
          {loading ? "Loading…" : "Apply Filter"}
        </button>
      </div>
      {error && <p className="credit-report-filter-error" role="alert">{error}</p>}
    </form>
  );
}
