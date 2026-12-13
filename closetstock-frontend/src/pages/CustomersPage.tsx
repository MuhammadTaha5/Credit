import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
} from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import {
  getCustomersRequest,
  getCustomerSummaryRequest,
} from "../api/customers";
import { CustomerBalanceText } from "../components/CustomerBalanceText";
import { useAuth } from "../context/auth-context";
import type {
  BalanceTypeFilter,
  CustomerListItem,
  CustomerSortField,
  CustomersPagination,
  CustomerSummary,
  SortOrder,
} from "../types/customers";
import { formatRs } from "../utils/amountInWords";
import "./CustomersPage.css";

const DEFAULT_PAGINATION: CustomersPagination = {
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 0,
};

export function CustomersPage() {
  const { user } = useAuth();
  const canCreateCustomer =
    user?.role === "superadmin" || user?.role === "admin";
  const location = useLocation();
  const locationState = location.state as { successMessage?: string } | null;
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const successMessage = bannerDismissed ? "" : locationState?.successMessage;

  const [summary, setSummary] = useState<CustomerSummary | null>(null);
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [pagination, setPagination] =
    useState<CustomersPagination>(DEFAULT_PAGINATION);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [balanceType, setBalanceType] = useState<BalanceTypeFilter>("all");
  const [sortBy, setSortBy] = useState<CustomerSortField>("createdAt");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const fetchSummary = async () => {
      try {
        const result = await getCustomerSummaryRequest();
        if (active) {
          setSummary(result);
        }
      } catch {
        // Table error banner handles API failures.
      } finally {
        if (active) {
          setSummaryLoading(false);
        }
      }
    };

    void fetchSummary();

    return () => {
      active = false;
    };
  }, [refreshTick]);

  useEffect(() => {
    let active = true;

    const fetchCustomers = async () => {
      try {
        const data = await getCustomersRequest({
          page,
          limit,
          search: appliedSearch || undefined,
          balanceType,
          sortBy,
          sortOrder,
        });

        if (active) {
          setCustomers(data.customers);
          setPagination(data.pagination);
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(
            getApiErrorMessage(err, "Unable to load customers. Please try again.")
          );
          setCustomers([]);
          setPagination(DEFAULT_PAGINATION);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchCustomers();

    return () => {
      active = false;
    };
  }, [page, limit, appliedSearch, balanceType, sortBy, sortOrder, refreshTick]);

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setAppliedSearch(searchInput.trim());
    setPage(1);
  };

  const handleClearSearch = () => {
    setLoading(true);
    setError("");
    setSearchInput("");
    setAppliedSearch("");
    setPage(1);
  };

  const handleSort = (field: CustomerSortField) => {
    setLoading(true);
    setError("");
    if (sortBy === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortOrder(field === "name" ? "asc" : "desc");
    }
    setPage(1);
  };

  const handleClearAllFilters = () => {
    setLoading(true);
    setError("");
    setSearchInput("");
    setAppliedSearch("");
    setBalanceType("all");
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
  };

  const handleRetry = () => {
    setLoading(true);
    setSummaryLoading(true);
    setError("");
    setRefreshTick((prev) => prev + 1);
  };

  const renderSortIcon = (field: CustomerSortField) => {
    if (sortBy !== field) {
      return <ArrowUpDown size={12} className="table-sort-idle" />;
    }
    return sortOrder === "asc" ? (
      <ArrowUp size={12} />
    ) : (
      <ArrowDown size={12} />
    );
  };

  const hasActiveFilters = Boolean(appliedSearch || balanceType !== "all");
  const startItem =
    pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.page * pagination.limit, pagination.total);

  return (
    <div className="customers-page">
      {successMessage && (
        <div className="users-success-banner" role="status">
          <span>{successMessage}</span>
          <button
            type="button"
            className="users-banner-close"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss notification"
          >
            <X size={15} />
          </button>
        </div>
      )}

      <section className="customers-summary-grid" aria-label="Customer summary">
        <article className="customers-summary-card">
          <span className="customers-summary-label">CUSTOMERS</span>
          <strong className="customers-summary-value customers-summary-value--total">
            {summaryLoading && !summary ? "—" : (summary?.totalCustomers ?? 0)}
          </strong>
        </article>

        <article className="customers-summary-card">
          <span className="customers-summary-label">RECEIVABLE</span>
          <strong className="customers-summary-value customers-summary-value--receivable">
            {summaryLoading && !summary
              ? "—"
              : formatRs(summary?.totalReceivable ?? "0.00")}
          </strong>
        </article>

        <article className="customers-summary-card">
          <span className="customers-summary-label">ADVANCE HELD</span>
          <strong className="customers-summary-value customers-summary-value--advance">
            {summaryLoading && !summary
              ? "—"
              : formatRs(summary?.totalAdvance ?? "0.00")}
          </strong>
        </article>

        <article className="customers-summary-card">
          <span className="customers-summary-label">NET BALANCE</span>
          <strong className="customers-summary-value">
            {summaryLoading && !summary
              ? "—"
              : formatRs(summary?.netBalance ?? "0.00")}
          </strong>
        </article>
      </section>

      <header className="customers-header-card">
        <h1>Customer Ledger</h1>

        {canCreateCustomer && (
          <Link to="/customers/new" className="customers-add-btn">
            <Plus size={16} />
            <span>Add Customer</span>
          </Link>
        )}
      </header>

      <section className="customers-filter-card">
        <form onSubmit={handleSearchSubmit} className="customers-search-form">
          <label htmlFor="customer-search" className="customers-search-label">
            Search name / phone
          </label>
          <div className="customers-search-row">
            <div className="customers-search-input-wrap">
              <input
                id="customer-search"
                type="text"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="e.g. Ali or 0300..."
              />
              {(searchInput || appliedSearch) && (
                <button
                  type="button"
                  className="users-search-clear"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <button
              type="submit"
              className="customers-search-btn"
              disabled={loading}
            >
              Search
            </button>
          </div>
        </form>

        <div className="customers-filters-row">
          <div className="customers-filter-field">
            <label htmlFor="customer-balance-type">Balance Type</label>
            <select
              id="customer-balance-type"
              className="customers-select"
              value={balanceType}
              onChange={(event) => {
                setLoading(true);
                setError("");
                setBalanceType(event.target.value as BalanceTypeFilter);
                setPage(1);
              }}
            >
              <option value="all">All balances</option>
              <option value="receivable">Receivable</option>
              <option value="advance">Advance</option>
              <option value="settled">Settled</option>
            </select>
          </div>

          <div className="customers-filter-field">
            <label htmlFor="customer-sort-by">Sort By</label>
            <select
              id="customer-sort-by"
              className="customers-select"
              value={sortBy}
              onChange={(event) => {
                setLoading(true);
                setError("");
                setSortBy(event.target.value as CustomerSortField);
                setPage(1);
              }}
            >
              <option value="createdAt">Newest / Created</option>
              <option value="name">Customer Name</option>
              <option value="balance">Balance</option>
            </select>
          </div>

          <div className="customers-filter-field">
            <label htmlFor="customer-sort-order">Order</label>
            <select
              id="customer-sort-order"
              className="customers-select"
              value={sortOrder}
              onChange={(event) => {
                setLoading(true);
                setError("");
                setSortOrder(event.target.value as SortOrder);
                setPage(1);
              }}
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </div>
        </div>
      </section>

      <section className="customers-table-card">
        {error ? (
          <div className="users-feedback users-feedback--error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="users-retry-btn"
              onClick={handleRetry}
            >
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="users-feedback" role="status">
            <div className="auth-loading-spinner" />
            <span>Loading customers...</span>
          </div>
        ) : customers.length === 0 ? (
          <div className="users-feedback">
            <p className="users-empty-title">No matching customers found</p>
            <p className="users-empty-subtitle">
              {hasActiveFilters
                ? "Try adjusting your search or balance filter."
                : "Get started by adding your first customer."}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                className="users-retry-btn"
                onClick={handleClearAllFilters}
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="customers-table-wrap">
              <table className="customers-table">
                <thead>
                  <tr>
                    <th>
                      <button
                        type="button"
                        className={`table-sort-btn ${sortBy === "name" ? "active" : ""}`}
                        onClick={() => handleSort("name")}
                      >
                        <span>CUSTOMER</span>
                        {renderSortIcon("name")}
                      </button>
                    </th>
                    <th>PHONE</th>
                    <th>ADDRESS</th>
                    <th className="customers-th-right">
                      <button
                        type="button"
                        className={`table-sort-btn ${sortBy === "balance" ? "active" : ""}`}
                        onClick={() => handleSort("balance")}
                      >
                        <span>BALANCE</span>
                        {renderSortIcon("balance")}
                      </button>
                    </th>
                    <th className="customers-action-col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer) => (
                    <tr key={customer.id}>
                      <td>
                        <Link
                          to={`/customers/${customer.id}`}
                          className="customers-name-link"
                        >
                          {customer.name}
                        </Link>
                      </td>
                      <td>{customer.phone}</td>
                      <td>{customer.address || "—"}</td>
                      <td className="customers-balance-col">
                        <CustomerBalanceText
                          balance={customer.balance}
                          balanceType={customer.balanceType}
                        />
                      </td>
                      <td className="customers-action-col">
                        <Link
                          to={`/customers/${customer.id}`}
                          className="customers-open-btn"
                        >
                          <span>Open</span>
                          <ArrowRight size={13} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {summary && (
                  <tfoot>
                    <tr>
                      <td colSpan={3}>Total Receivable</td>
                      <td className="customers-total-receivable-val">
                        {formatRs(summary.totalReceivable)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            <div className="customers-mobile-list">
              {customers.map((customer) => (
                <article key={`m-${customer.id}`} className="customers-mobile-card">
                  <div className="customers-mobile-top">
                    <div>
                      <Link
                        to={`/customers/${customer.id}`}
                        className="customers-name-link"
                      >
                        {customer.name}
                      </Link>
                      <div className="customers-mobile-meta">
                        <span>{customer.phone}</span>
                        <span>{customer.address || "—"}</span>
                      </div>
                    </div>

                    <Link
                      to={`/customers/${customer.id}`}
                      className="customers-open-btn"
                    >
                      <span>Open</span>
                      <ArrowRight size={13} />
                    </Link>
                  </div>

                  <div>
                    <CustomerBalanceText
                      balance={customer.balance}
                      balanceType={customer.balanceType}
                    />
                  </div>
                </article>
              ))}

              {summary && (
                <div className="customers-mobile-total">
                  <span>Total Receivable</span>
                  <span className="customers-total-receivable-val">
                    {formatRs(summary.totalReceivable)}
                  </span>
                </div>
              )}
            </div>
          </>
        )}

        <div className="customers-footer-bar">
          <div className="users-pagination-info">
            <span>
              Showing {startItem}–{endItem} of {pagination.total}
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
              aria-label="Rows per page"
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
      </section>
    </div>
  );
}
