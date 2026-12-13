import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import { getCustomerByIdRequest } from "../api/customers";
import { CustomerBalanceText } from "../components/CustomerBalanceText";
import type { CustomerDetail } from "../types/customers";
import { formatRs } from "../utils/amountInWords";
import "./CustomerDetailPage.css";

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 10);
}

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const numericId = Number(id);
  const isValidId = Boolean(id) && Number.isInteger(numericId) && numericId > 0;

  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [loading, setLoading] = useState(isValidId);
  const [error, setError] = useState(
    isValidId ? "" : "Invalid customer ID."
  );

  useEffect(() => {
    if (!isValidId) return;

    let active = true;

    const fetchCustomer = async () => {
      try {
        const result = await getCustomerByIdRequest(numericId);
        if (active) {
          setCustomer(result);
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(getApiErrorMessage(err, "Unable to load customer details."));
          setCustomer(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchCustomer();

    return () => {
      active = false;
    };
  }, [numericId, isValidId]);

  if (loading) {
    return (
      <div className="customer-detail-page">
        <div className="customer-detail-card users-feedback" role="status">
          <div className="auth-loading-spinner" />
          <span>Loading customer details...</span>
        </div>
      </div>
    );
  }

  if (error || !customer) {
    return (
      <div className="customer-detail-page">
        <div
          className="customer-detail-card users-feedback users-feedback--error"
          role="alert"
        >
          <span>{error || "Customer not found."}</span>
        </div>
        <Link to="/customers" className="back-to-users-link">
          <ArrowLeft size={15} />
          <span>Back to customers</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="customer-detail-page">
      <header className="customer-detail-header">
        <div>
          <h1>{customer.name}</h1>
          <span className="customer-detail-phone">{customer.phone}</span>
        </div>

        <div className="customer-detail-balance-box">
          <span className="customer-detail-balance-label">Current Balance</span>
          <CustomerBalanceText
            balance={customer.balance}
            balanceType={customer.balanceType}
          />
        </div>
      </header>

      <section className="customer-detail-card">
        <h2>Customer Profile</h2>

        <div className="customer-detail-grid">
          <div className="customer-detail-item">
            <span className="customer-detail-item-label">Phone</span>
            <span className="customer-detail-item-value">{customer.phone}</span>
          </div>

          <div className="customer-detail-item">
            <span className="customer-detail-item-label">Address</span>
            <span className="customer-detail-item-value">
              {customer.address || "—"}
            </span>
          </div>

          <div className="customer-detail-item">
            <span className="customer-detail-item-label">Opening Balance</span>
            <span className="customer-detail-item-value">
              {formatRs(customer.openingBalance)}
              {Number(customer.openingBalance) < 0 ? " (Advance)" : ""}
            </span>
          </div>

          <div className="customer-detail-item">
            <span className="customer-detail-item-label">Opening Date</span>
            <span className="customer-detail-item-value">
              {formatDate(customer.openingDate)}
            </span>
          </div>

          <div className="customer-detail-item">
            <span className="customer-detail-item-label">Credit Limit</span>
            <span className="customer-detail-item-value">
              {customer.creditLimit === null
                ? "No limit"
                : formatRs(customer.creditLimit)}
            </span>
          </div>

          <div className="customer-detail-item">
            <span className="customer-detail-item-label">Default Due Days</span>
            <span className="customer-detail-item-value">
              {customer.defaultDueDays === null
                ? "—"
                : `${customer.defaultDueDays} days`}
            </span>
          </div>
        </div>
      </section>

      <div>
        <Link to="/customers" className="back-to-users-link">
          <ArrowLeft size={15} />
          <span>Back to customers</span>
        </Link>
      </div>
    </div>
  );
}
