import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Banknote,
  CalendarDays,
  ChartNoAxesCombined,
  Clock3,
  CreditCard,
  FileText,
  Plus,
  RefreshCw,
  Users,
  Wallet,
} from "lucide-react";
import {
  getDashboardRequest,
  type DashboardData,
  type DashboardTrendPeriod,
} from "../api/dashboard";
import { getApiErrorMessage } from "../api/client";
import { getCustomersRequest } from "../api/customers";
import { DashboardTrendChart } from "../components/dashboard/DashboardTrendChart";
import { useAuth } from "../context/auth-context";
import { formatRs } from "../utils/amountInWords";
import "./DashboardPage.css";

const TREND_PERIODS: Array<{ value: DashboardTrendPeriod; label: string }> = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "3m", label: "3 months" },
  { value: "6m", label: "6 months" },
  { value: "1y", label: "1 year" },
];

const AGING_CATEGORIES = [
  "Not overdue",
  "1–30 days",
  "31–60 days",
  "61–90 days",
  "90+ days",
];

function formatAmount(value: string | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return "—";
  }
  return formatRs(value);
}

function formatCurrentDate(): string {
  return new Intl.DateTimeFormat("en-PK", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Karachi",
  }).format(new Date());
}

function formatActivityDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function formatMonth(): string {
  return new Intl.DateTimeFormat("en-PK", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Karachi",
  }).format(new Date());
}

export function DashboardPage() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<DashboardTrendPeriod>("30d");
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [receivableCustomers, setReceivableCustomers] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [customerCountLoading, setCustomerCountLoading] = useState(true);
  const [error, setError] = useState("");
  const [customerCountError, setCustomerCountError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;

    void getDashboardRequest(period)
      .then((result) => {
        if (active) setDashboard(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setDashboard(null);
          setError(getApiErrorMessage(requestError, "Unable to load dashboard data."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [period, refreshKey, user]);

  useEffect(() => {
    if (!user) return;
    let active = true;

    void getCustomersRequest({
      page: 1,
      limit: 1,
      balanceType: "receivable",
    })
      .then((result) => {
        if (active) setReceivableCustomers(result.pagination.total);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setReceivableCustomers(null);
          setCustomerCountError(
            getApiErrorMessage(requestError, "Unable to load customers with outstanding balances.")
          );
        }
      })
      .finally(() => {
        if (active) setCustomerCountLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey, user]);

  if (!user) return null;

  const canCreateCustomer = user.role === "superadmin" || user.role === "admin";
  const metrics = [
    {
      label: "Total receivable",
      value: dashboard?.overview.totalReceivable,
      note: "Outstanding customer balances",
      icon: Wallet,
      tone: "receivable",
    },
    {
      label: "Customers",
      value: dashboard?.overview.totalCustomers,
      note: "Registered customers",
      icon: Users,
      tone: "customers",
    },
    {
      label: "Today's credit",
      value: dashboard?.overview.todayCredit,
      note: "Credit given today",
      icon: CreditCard,
      tone: "credit",
    },
    {
      label: "Today's payments",
      value: dashboard?.overview.todayPayments,
      note: "Payments received today",
      icon: Banknote,
      tone: "payments",
    },
    {
      label: "Monthly credit given",
      value: dashboard?.overview.monthlyCredit,
      note: formatMonth(),
      icon: CalendarDays,
      tone: "monthly-credit",
    },
    {
      label: "Monthly payments received",
      value: dashboard?.overview.monthlyPayments,
      note: formatMonth(),
      icon: Activity,
      tone: "monthly-payments",
    },
  ];

  return (
    <div className="dashboard-page dashboard-overview">
      <header className="dashboard-overview-header">
        <div>
          <span className="dashboard-overview-eyebrow">
            <ChartNoAxesCombined size={15} /> ClosetStock Dashboard
          </span>
          <h1>Welcome, {user.full_name} <span aria-hidden="true">👋</span></h1>
          <p>{formatCurrentDate()} <span aria-hidden="true">·</span> Your receivables and collection activity at a glance.</p>
        </div>
        <Link
          to={canCreateCustomer ? "/customers/new" : "/customers"}
          className="dashboard-primary-action"
        >
          {canCreateCustomer ? <Plus size={16} /> : <Users size={16} />}
          {canCreateCustomer ? "Add Customer" : "View Customers"}
        </Link>
      </header>

      {error && (
        <div className="dashboard-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setCustomerCountLoading(true);
              setError("");
              setCustomerCountError("");
              setRefreshKey((current) => current + 1);
            }}
            disabled={loading}
          >
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}

      <section className="dashboard-metrics-grid" aria-label="Financial overview">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          const value = typeof metric.value === "number"
            ? metric.value.toLocaleString("en-US")
            : formatAmount(metric.value);

          return (
            <article
              className={`dashboard-metric-card dashboard-metric-card--${metric.tone}`}
              key={metric.label}
            >
              <div className="dashboard-metric-top">
                <span className="dashboard-metric-label">{metric.label}</span>
                <span className="dashboard-metric-icon"><Icon size={17} /></span>
              </div>
              <strong>{loading && !dashboard ? "—" : value}</strong>
              <small>{metric.note}</small>
            </article>
          );
        })}
      </section>

      <section className="dashboard-main-grid" aria-label="Receivables and quick actions">
        <article className="dashboard-card dashboard-receivables-card">
          <div className="dashboard-card-heading">
            <div>
              <h2>Receivables overview</h2>
              <p>Outstanding balances and ageing at a glance</p>
            </div>
            <Link to="/customers" className="dashboard-text-link">
              Customers <ArrowRight size={14} />
            </Link>
          </div>

          <div className="dashboard-receivables-layout">
            <div className="dashboard-total-receivable">
              <span>Total outstanding</span>
              <strong>{loading && !dashboard ? "—" : formatAmount(dashboard?.overview.totalReceivable)}</strong>
              <small>
                {customerCountLoading
                  ? "Counting customers with balances…"
                  : receivableCustomers === null
                    ? "Customer balance count unavailable"
                    : `${receivableCustomers.toLocaleString("en-US")} ${
                        receivableCustomers === 1 ? "customer has" : "customers have"
                      } an outstanding balance`}
              </small>
              {customerCountError && (
                <div className="dashboard-inline-error" role="alert">
                  <span>{customerCountError}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setLoading(true);
                      setCustomerCountLoading(true);
                      setError("");
                      setCustomerCountError("");
                      setRefreshKey((current) => current + 1);
                    }}
                    disabled={customerCountLoading}
                  >
                    Retry
                  </button>
                </div>
              )}
            </div>

            <div className="dashboard-aging">
              <div className="dashboard-aging-heading">
                <h3>Receivables ageing</h3>
                <span>Due-date data unavailable</span>
              </div>
              <ul>
                {AGING_CATEGORIES.map((category) => (
                  <li key={category}>
                    <span>{category}</span>
                    <strong>—</strong>
                  </li>
                ))}
              </ul>
              <p>Amounts require outstanding balances grouped by each credit's due date.</p>
            </div>
          </div>
        </article>

        <article className="dashboard-card dashboard-actions-card">
          <div className="dashboard-card-heading">
            <div>
              <h2>Quick actions</h2>
              <p>Common tasks to keep business moving</p>
            </div>
          </div>
          <div className="dashboard-actions-list">
            {canCreateCustomer && (
              <Link to="/customers/new" className="dashboard-action-link dashboard-action-link--primary">
                <span className="dashboard-action-icon"><Plus size={17} /></span>
                <span><strong>Add Customer</strong><small>Create a customer record</small></span>
                <ArrowRight size={16} />
              </Link>
            )}
            <Link to="/bulk-entry" className="dashboard-action-link">
              <span className="dashboard-action-icon"><CreditCard size={17} /></span>
              <span><strong>Add Credit</strong><small>Record a new bill</small></span>
              <ArrowRight size={16} />
            </Link>
            <Link to="/bulk-entry?type=payment" className="dashboard-action-link">
              <span className="dashboard-action-icon"><Banknote size={17} /></span>
              <span><strong>Record Payment</strong><small>Enter a customer collection</small></span>
              <ArrowRight size={16} />
            </Link>
            <Link to="/reports" className="dashboard-action-link">
              <span className="dashboard-action-icon"><FileText size={17} /></span>
              <span><strong>View Reports</strong><small>Explore business reports</small></span>
              <ArrowRight size={16} />
            </Link>
          </div>
        </article>
      </section>

      <section className="dashboard-card dashboard-trends-card" aria-labelledby="dashboard-trends-title">
        <div className="dashboard-card-heading">
          <div>
            <div className="dashboard-trend-heading-title">
              <h2 id="dashboard-trends-title">Credit vs payments</h2>
              <span>Recommended</span>
            </div>
            <p>Compare money given on credit against payments collected.</p>
          </div>
          <div className="dashboard-trend-heading-actions">
            {loading && <span className="dashboard-chart-loading" role="status">Updating trend…</span>}
            <label className="dashboard-period-filter">
              <span>Period</span>
              <select
                value={period}
                onChange={(event) => {
                  setLoading(true);
                  setError("");
                  setPeriod(event.target.value as DashboardTrendPeriod);
                }}
              >
                {TREND_PERIODS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {dashboard ? (
          <DashboardTrendChart
            points={dashboard.trends.creditVsPayments}
            grouping={dashboard.trends.grouping}
          />
        ) : (
          <p className="dashboard-empty-message">
            {loading ? "Loading trend data…" : "Trend data is unavailable."}
          </p>
        )}
      </section>

      <section className="dashboard-attention-grid" aria-label="Customers requiring attention">
        <article className="dashboard-card">
          <div className="dashboard-card-heading">
            <div>
              <h2>Highest outstanding balances</h2>
              <p>Customers with the largest receivables</p>
            </div>
            <Link to="/customers" className="dashboard-text-link">
              View all <ArrowRight size={14} />
            </Link>
          </div>
          {loading && !dashboard ? (
            <p className="dashboard-empty-message">Loading customer balances…</p>
          ) : !dashboard ? (
            <p className="dashboard-empty-message">Customer balance data is unavailable.</p>
          ) : (dashboard?.customers.highestBalances.length ?? 0) > 0 ? (
            <ul className="dashboard-customer-list">
              {dashboard?.customers.highestBalances.map((customer, index) => (
                <li key={customer.customerId}>
                  <span className="dashboard-customer-rank">{index + 1}</span>
                  <div className="dashboard-customer-info">
                    <Link to={`/customers/${customer.customerId}`}>{customer.name}</Link>
                    <small>{customer.phone || "Phone unavailable"}</small>
                    <small>
                      {customer.lastPaymentDate
                        ? `Last payment ${formatActivityDate(customer.lastPaymentDate)}`
                        : "No recorded payments"}
                    </small>
                  </div>
                  <strong className="dashboard-customer-balance">{formatAmount(customer.balance)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dashboard-empty-message">No customers have an outstanding balance.</p>
          )}
        </article>

        <article className="dashboard-card dashboard-no-payment-card">
          <div className="dashboard-card-heading">
            <div>
              <h2>No recent payments</h2>
              <p>
                {dashboard
                  ? `No payment in ${dashboard.customers.noRecentPayments.thresholdDays} days${
                      dashboard.customers.noRecentPayments.cutoffDate
                        ? ` · cutoff ${dashboard.customers.noRecentPayments.cutoffDate}`
                        : ""
                    }`
                  : "Customers with an outstanding balance"}
              </p>
            </div>
            <span className="dashboard-attention-icon"><Clock3 size={17} /></span>
          </div>
          {loading && !dashboard ? (
            <p className="dashboard-empty-message">Loading customer activity…</p>
          ) : !dashboard ? (
            <p className="dashboard-empty-message">Customer activity data is unavailable.</p>
          ) : (dashboard?.customers.noRecentPayments.customers.length ?? 0) > 0 ? (
            <>
              <ul className="dashboard-customer-list">
                {dashboard?.customers.noRecentPayments.customers.map((customer) => (
                  <li key={customer.customerId}>
                    <div className="dashboard-customer-info">
                      <Link to={`/customers/${customer.customerId}`}>{customer.name}</Link>
                      <small>
                        {customer.lastPaymentDate
                          ? `Last payment ${formatActivityDate(customer.lastPaymentDate)}`
                          : "No recorded payments"}
                      </small>
                    </div>
                    <strong className="dashboard-customer-balance">{formatAmount(customer.balance)}</strong>
                  </li>
                ))}
              </ul>
              <Link to="/reports" className="dashboard-report-link">
                View reports <ArrowRight size={14} />
              </Link>
            </>
          ) : (
            <div className="dashboard-no-payment-empty">
              <span className="dashboard-no-payment-check"><Clock3 size={16} /></span>
              <p>No customers with positive balances are past the recent-payment threshold.</p>
              <Link to="/reports" className="dashboard-report-link">
                View reports <ArrowRight size={14} />
              </Link>
            </div>
          )}
        </article>
      </section>

      <section className="dashboard-card dashboard-activity-card" aria-labelledby="dashboard-activity-title">
        <div className="dashboard-card-heading">
          <div>
            <h2 id="dashboard-activity-title">Recent activity</h2>
            <p>Latest 10 credits and payments</p>
          </div>
          <Link to="/reports" className="dashboard-text-link">
            View reports <ArrowRight size={14} />
          </Link>
        </div>
        {loading && !dashboard ? (
          <p className="dashboard-empty-message">Loading recent activity…</p>
        ) : !dashboard ? (
          <p className="dashboard-empty-message">Recent activity data is unavailable.</p>
        ) : (dashboard?.recentActivity.length ?? 0) > 0 ? (
          <div className="dashboard-activity-table-wrap">
            <table className="dashboard-activity-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Type</th>
                  <th scope="col">Details</th>
                  <th scope="col" className="dashboard-align-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {dashboard?.recentActivity.map((activity) => (
                  <tr key={`${activity.type}-${activity.id}`}>
                    <td>{formatActivityDate(activity.date)}</td>
                    <td>
                      <Link to={`/customers/${activity.customerId}`}>{activity.customerName}</Link>
                    </td>
                    <td>
                      <span className={`dashboard-activity-badge dashboard-activity-badge--${activity.type.toLowerCase()}`}>
                        {activity.type === "CREDIT" ? "Credit" : "Payment"}
                      </span>
                    </td>
                    <td>{activity.details || "—"}</td>
                    <td className="dashboard-align-right dashboard-activity-amount">
                      {formatAmount(activity.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="dashboard-empty-message">No recent credits or payments.</p>
        )}
      </section>
    </div>
  );
}
