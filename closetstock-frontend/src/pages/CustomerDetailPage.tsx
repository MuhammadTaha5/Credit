import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, FileSpreadsheet, Printer } from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import { getCustomerByIdRequest } from "../api/customers";
import { getCustomerLedgerRequest } from "../api/ledger";
import { AddCreditForm } from "../components/AddCreditForm";
import { CustomerBalanceText } from "../components/CustomerBalanceText";
import { CustomerLedger } from "../components/CustomerLedger";
import { RecordPaymentForm } from "../components/RecordPaymentForm";
import { useAuth } from "../context/auth-context";
import type { BalanceType, CustomerDetail } from "../types/customers";
import { formatRs } from "../utils/amountInWords";
import {
  exportCustomerLedgerCsv,
  exportCustomerLedgerExcel,
} from "../utils/ledgerExport";
import "./CustomerDetailPage.css";

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 10);
}

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const numericId = Number(id);
  const isValidId = Boolean(id) && Number.isInteger(numericId) && numericId > 0;

  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [loading, setLoading] = useState(isValidId);
  const [ledgerRefreshTick, setLedgerRefreshTick] = useState(0);
  const [exporting, setExporting] = useState<"csv" | "xls" | null>(null);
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

  const handleBalanceUpdated = (
    balance: string,
    balanceType: BalanceType
  ) => {
    setCustomer((prev) =>
      prev ? { ...prev, balance, balanceType } : prev
    );
    setLedgerRefreshTick((prev) => prev + 1);
  };

  const handleExport = async (format: "csv" | "xls") => {
    if (!customer || exporting) return;
    setExporting(format);

    try {
      const ledger = await getCustomerLedgerRequest(customer.id, {
        page: 1,
        limit: 100,
      });

      const preparedBy = user?.full_name || user?.username || "Staff";

      if (format === "xls") {
        exportCustomerLedgerExcel({ customer, ledger, preparedBy });
      } else {
        exportCustomerLedgerCsv({ customer, ledger, preparedBy });
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to export customer ledger."));
    } finally {
      setExporting(null);
    }
  };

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

        <div className="customer-detail-right">
          <div className="customer-detail-balance-box">
            <span className="customer-detail-balance-label">
              CURRENT BALANCE
            </span>
            <CustomerBalanceText
              balance={customer.balance}
              balanceType={customer.balanceType}
            />
          </div>

          <div className="customer-detail-tools">
            <button
              type="button"
              className="detail-tool-btn detail-tool-btn--excel"
              onClick={() => void handleExport("xls")}
              disabled={exporting !== null}
            >
              <FileSpreadsheet size={13} />
              <span>{exporting === "xls" ? "Exporting..." : "Excel"}</span>
            </button>

            <button
              type="button"
              className="detail-tool-btn detail-tool-btn--csv"
              onClick={() => void handleExport("csv")}
              disabled={exporting !== null}
            >
              <Download size={13} />
              <span>{exporting === "csv" ? "Exporting..." : "CSV"}</span>
            </button>

            <button
              type="button"
              className="detail-tool-btn detail-tool-btn--print"
              onClick={() => window.print()}
            >
              <Printer size={13} />
              <span>Print</span>
            </button>
          </div>
        </div>
      </header>

      <div className="customer-ledger-forms-grid">
        <AddCreditForm
          customerId={customer.id}
          defaultDueDays={customer.defaultDueDays}
          onBalanceUpdated={handleBalanceUpdated}
        />

        <RecordPaymentForm
          customerId={customer.id}
          onBalanceUpdated={handleBalanceUpdated}
        />
      </div>

      <CustomerLedger
        customerId={customer.id}
        refreshSignal={ledgerRefreshTick}
      />

      <section className="customer-detail-card">
        <h2>Customer Profile</h2>

        <div className="customer-detail-grid">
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
