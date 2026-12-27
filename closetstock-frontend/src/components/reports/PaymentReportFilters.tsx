import { useState } from "react";
import type { PaymentMode } from "../../types/payments";
import type { CustomerListItem } from "../../types/customers";
import { PAYMENT_MODES } from "../../types/payments";
import {
  getMostRecentSaturdayDateString,
  getTodayDateString,
} from "../../utils/date";
import { ReportCustomerPicker } from "./ReportCustomerPicker";
import "./CreditReportFilters.css";
import "./PaymentReportFilters.css";

export interface PaymentReportFilterValues {
  from: string;
  to: string;
  customerId?: number;
  mode?: PaymentMode;
}

interface PaymentReportFiltersProps {
  onApply: (filters: PaymentReportFilterValues) => void;
  loading: boolean;
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

export function PaymentReportFilters({
  onApply,
  loading,
}: PaymentReportFiltersProps) {
  const [initialRange] = useState(() => {
    const to = getTodayDateString();
    return { from: getMostRecentSaturdayDateString(), to };
  });
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [customer, setCustomer] = useState<CustomerListItem | null>(null);
  const [mode, setMode] = useState<PaymentMode | "">("");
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
      ...(customer ? { customerId: customer.id } : {}),
      ...(mode ? { mode } : {}),
    });
  };

  return (
    <form className="credit-report-filter-card" onSubmit={handleSubmit} noValidate>
      <div className="credit-report-filter-fields payment-report-filter-fields">
        <div className="credit-report-filter-field">
          <label htmlFor="payment-report-from">From <span>*</span></label>
          <input
            id="payment-report-from"
            type="date"
            required
            value={from}
            disabled={loading}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>
        <div className="credit-report-filter-field">
          <label htmlFor="payment-report-to">To <span>*</span></label>
          <input
            id="payment-report-to"
            type="date"
            required
            value={to}
            disabled={loading}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
        <div className="credit-report-filter-field credit-report-filter-field--customer">
          <label>Customer <span className="credit-report-optional">(optional)</span></label>
          <ReportCustomerPicker
            customer={customer}
            onSelect={setCustomer}
            disabled={loading}
          />
        </div>
        <div className="credit-report-filter-field payment-report-filter-mode">
          <label htmlFor="payment-report-mode">
            Mode <span className="credit-report-optional">(optional)</span>
          </label>
          <select
            id="payment-report-mode"
            value={mode}
            disabled={loading}
            onChange={(event) => setMode(event.target.value as PaymentMode | "")}
          >
            <option value="">All modes</option>
            {PAYMENT_MODES.map((paymentMode) => (
              <option key={paymentMode} value={paymentMode}>{paymentMode}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="credit-report-apply-button" disabled={loading}>
          {loading ? "Loading…" : "Apply Filter"}
        </button>
      </div>
      {error && <p className="credit-report-filter-error" role="alert">{error}</p>}
    </form>
  );
}
