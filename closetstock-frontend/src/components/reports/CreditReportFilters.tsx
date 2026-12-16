import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { getCustomersRequest } from "../../api/customers";
import type { CreditReportFilters as FilterValues } from "../../api/creditReports";
import type { CustomerListItem } from "../../types/customers";
import { addDaysToDateString, getTodayDateString } from "../../utils/date";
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

function CustomerSearch({
  customer,
  onSelect,
  disabled,
}: {
  customer: CustomerListItem | null;
  onSelect: (customer: CustomerListItem | null) => void;
  disabled: boolean;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CustomerListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const search = query.trim();
    if (customer || search.length < 2) {
      return;
    }

    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      void getCustomersRequest({
        page: 1,
        limit: 10,
        search,
        sortBy: "name",
        sortOrder: "asc",
      })
        .then((data) => {
          if (active) {
            setResults(data.customers);
            setOpen(true);
          }
        })
        .catch(() => {
          if (active) {
            setResults([]);
            setError("Unable to search customers. Try again.");
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [customer, query]);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, []);

  return (
    <div className="credit-report-customer-search" ref={wrapperRef}>
      {customer ? (
        <div className="credit-report-selected-customer">
          <span>
            <strong>{customer.name}</strong>
            <small>{customer.phone}</small>
          </span>
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              setQuery("");
              setOpen(false);
            }}
            disabled={disabled}
            aria-label="Clear selected customer"
          >
            <X size={15} />
          </button>
        </div>
      ) : (
        <>
          <Search size={15} aria-hidden="true" />
          <input
            aria-label="Search customer by name or phone"
            autoComplete="off"
            disabled={disabled}
            value={query}
            placeholder="Search by name or phone (optional)"
            onChange={(event) => {
              const nextQuery = event.target.value;
              setQuery(nextQuery);
              setOpen(nextQuery.trim().length >= 2);
              if (nextQuery.trim().length < 2) setResults([]);
              setError("");
            }}
            onFocus={() => {
              if (query.trim().length >= 2) setOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setOpen(false);
            }}
          />
          <ChevronDown size={14} aria-hidden="true" />
          {open && query.trim().length >= 2 && (
            <div className="credit-report-customer-results" role="listbox">
              {loading && <div className="credit-report-customer-empty">Searching…</div>}
              {!loading && error && (
                <div className="credit-report-customer-empty" role="alert">{error}</div>
              )}
              {!loading && !error && results.length === 0 && (
                <div className="credit-report-customer-empty">No matching customers.</div>
              )}
              {!loading && results.map((item) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  key={item.id}
                  onClick={() => {
                    onSelect(item);
                    setQuery("");
                    setResults([]);
                    setOpen(false);
                  }}
                >
                  <span><strong>{item.name}</strong><small>{item.phone}</small></span>
                  <Check size={15} />
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function CreditReportFilters({
  onApply,
  loading,
  showCustomer = true,
}: CreditReportFiltersProps) {
  const [initialRange] = useState(() => {
    const to = getTodayDateString();
    return { from: addDaysToDateString(to, -30), to };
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
            <CustomerSearch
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
