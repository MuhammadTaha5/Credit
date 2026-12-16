import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { getCustomersRequest } from "../../api/customers";
import type { CustomerListItem } from "../../types/customers";
import "./ReportCustomerPicker.css";

interface ReportCustomerPickerProps {
  customer: CustomerListItem | null;
  onSelect: (customer: CustomerListItem | null) => void;
  disabled: boolean;
}

export function ReportCustomerPicker({
  customer,
  onSelect,
  disabled,
}: ReportCustomerPickerProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CustomerListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const search = query.trim();
    if (customer || search.length < 2) return;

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
    <div className="report-customer-picker" ref={wrapperRef}>
      {customer ? (
        <div className="report-selected-customer">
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
            <div className="report-customer-results" role="listbox">
              {loading && <div className="report-customer-empty">Searching…</div>}
              {!loading && error && (
                <div className="report-customer-empty" role="alert">{error}</div>
              )}
              {!loading && !error && results.length === 0 && (
                <div className="report-customer-empty">No matching customers.</div>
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
